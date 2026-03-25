import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import bodyParser from "body-parser";
import { v4 as uuidv4 } from "uuid";
import Razorpay from "razorpay";
import PDFDocument from "pdfkit";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";


import authRoutes from "./routes/auth.js";
import adminRoutes from "./routes/admin.js";
import { requireAuth, requireRole } from "./middleware/auth.js";
import { Order } from "./models/Order.js";
dotenv.config();

// INIT APP
const app = express();
// app.use(cors());


app.use(cors({
  origin: "http://localhost:5173",
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));

app.use(cookieParser());
app.use(express.json());
app.use(bodyParser.json());

// MongoDB connection
await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
console.log("✅ MongoDB connected");

// -------------------------------
// OPTIONAL: Razorpay Integration
// -------------------------------
const razorpay = new Razorpay({
  key_id: "YOUR_RAZORPAY_KEY",
  key_secret: "YOUR_RAZORPAY_SECRET",
});


app.use("/api/auth", authRoutes);

// -------------------------------------------------------
// 1️⃣ Create Checkout Order (from frontend)
// -------------------------------------------------------
app.post("/api/create-order", requireAuth, async (req, res) => {
  const userId = req.user.sub;
  const { items, address, paymentMethod } = req.body;

  const amount = items.reduce((sum, item) => sum + item.price * item.qty, 0);

  const orderId = uuidv4();

  // pseudo-code inside your create-order endpoint:
function getCoupon(code) {
  const catalog = [
    { code: "WELCOME10", type: "percent", value: 10, minSubtotal: 500, maxDiscount: 300 },
    { code: "FLAT100", type: "flat", value: 100, minSubtotal: 399 },
    { code: "BIG20", type: "percent", value: 20, minSubtotal: 1999, maxDiscount: 600 },
  ];
  return catalog.find(c => c.code.toUpperCase() === code?.toUpperCase()) || null;
}

function computeTotals(items, couponCode, taxRate = 0.18) {
  const subtotal = items.reduce((sum, it) => sum + it.price * it.qty, 0);
  const c = getCoupon(couponCode);
  let discount = 0;
  if (c && (!c.minSubtotal || subtotal >= c.minSubtotal)) {
    discount = c.type === "percent" ? (subtotal * c.value) / 100 : c.value;
    if (c.maxDiscount && discount > c.maxDiscount) discount = c.maxDiscount;
    discount = Math.max(0, Math.min(discount, subtotal));
  }
  const taxable = Math.max(0, subtotal - discount);
  const tax = Math.max(0, taxable * taxRate);
  const total = Math.max(0, taxable + tax);
  return { subtotal, discount, taxRate, tax, total };
}

  // Save order in DB (Payment Pending)
  const newOrder = new Order({
    orderId,
    userId,
    items,
    address,
    amount,
    paymentMethod,
    paymentStatus: "Pending",
    status: "Placed",
  });

  await newOrder.save();

  res.json({
    success: true,
    orderId,
    amount,
  });
});


// -------------------------------------------------------
// 2️⃣ PAY USING MOCK PAYMENT or Razorpay
// -------------------------------------------------------
app.post("/api/pay-order", requireAuth, async (req, res) => {
  const { orderId, method } = req.body;
  if (!orderId || !method) {
    return res.status(400).json({ success: false, message: "orderId and method are required" });
  }

  const doc = await Order.findOne({ orderId });
  if (!doc) {
    return res.status(404).json({ success: false, message: "Order not found" });
  }

  doc.paymentMethod = method.toUpperCase();
  doc.paymentStatus = method.toLowerCase() === "cod" ? "Pending" : "Paid";
  doc.status = method.toLowerCase() === "cod" ? "Placed" : "Delivered"; 
  await doc.save();

  res.json({ success: true, message: "Payment processed", order: { orderId: doc.orderId, paymentMethod: doc.paymentMethod, paymentStatus: doc.paymentStatus, status: doc.status } });
});


// -------------------------------------------------------
// 3️⃣ Order History API
// -------------------------------------------------------
app.get("/api/orders/:userId", requireAuth, async (req, res) => {
  const { userId } = req.params;
  if (req.user.role !== "admin" && req.user.email !== req.params.userId) return res.status(403).json({ message: "Forbidden" });
  const orders = await Order.find({ userId }).sort({ createdAt: -1 });
  res.json(orders);
});


// -------------------------------------------------------
// 4️⃣ Order Detail API
// -------------------------------------------------------
app.get("/api/order/:orderId", requireAuth, async (req, res) => {
  const order = await Order.findOne({ orderId: req.params.orderId });
  if (!order) return res.status(404).json({ message: "Not found" });
  res.json(order);
});

// ----------------------------
// Generate PDF Invoice
// ----------------------------

app.get("/api/order/:id/invoice", requireAuth, async (req, res) => {
  try {
    const order = await Order.findOne({ orderId: req.params.id });

    if (!order) {
      return res.status(404).json({ error: "Order not found" });
    }

    const doc = new PDFDocument();

    res.setHeader("Content-type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename=invoice_${order.orderId}.pdf`);

    doc.fontSize(24).text("Invoice", { align: "center" });
    doc.moveDown();

    doc.fontSize(14).text(`Order ID: ${order.orderId}`);
    doc.text(`Date: ${order.createdAt}`);
    doc.text(`Payment: ${order.paymentMethod} (${order.paymentStatus})`);
    doc.moveDown();

    doc.fontSize(18).text("Items:");
    order.items.forEach((item) => {
      doc.fontSize(12).text(`${item.title} - Qty: ${item.qty} - ₹${item.price * item.qty}`);
    });

    doc.moveDown();

    doc.fontSize(14).text(`Subtotal: ₹${order.amount}`);
    doc.text(`Shipping: ₹49`);
    doc.text(`Total: ₹${order.amount + 49}`);

    doc.end();
    doc.pipe(res);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Invoice generation failed" });
  }
});

app.post("/api/order/:id/cancel", async (req, res) => {
  const order = await Order.findOne({ orderId: req.params.id });

  if (!order) return res.status(404).json({ error: "Order not found" });

  order.status = "Cancelled";
  order.paymentStatus = "Refund Initiated";
  await order.save();

  res.json({ success: true });
});

app.post("/api/order/:id/return", async (req, res) => {
  const order = await Order.findOne({ orderId: req.params.id });
  if (!order) return res.status(404).json({ error: "Order not found" });

  order.status = "Return Requested";
  order.paymentStatus = "Refund Pending";
  await order.save();

  res.json({ success: true });
});


app.get("/api/admin/stats", requireAuth, requireRole("admin"), async (req, res) => {
  // Your admin logic here; dummy sample:
  const usersCount = await mongoose.connection.db.collection("users").countDocuments();
  const ordersCount = await mongoose.connection.db.collection("orders").countDocuments();
  res.json({ usersCount, ordersCount });
});


app.post("/api/admin/orders/:id/cancel", requireAuth, requireRole("admin"), async (req, res) => {
  res.json({ success: true });
});

app.use("/api/admin", requireAuth, requireRole("admin"), adminRoutes);

// Start server
app.listen(5000, () => console.log("Server running on port 5000"));