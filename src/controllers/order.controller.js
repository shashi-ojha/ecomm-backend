import { v4 as uuidv4 } from "uuid";
import PDFDocument from "pdfkit";
import { Order } from "../models/Order.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

/* POST /api/create-order */
export const createOrder = asyncHandler(async (req, res) => {
  const userId = req.user.sub;
  const userEmail = req.user.email;
  const { items, address, paymentMethod } = req.body;

  const amount = (items || []).reduce((sum, it) => sum + it.price * it.qty, 0);
  const orderId = uuidv4();

  const order = await Order.create({
    orderId,
    userId,
    userEmail,
    items,
    address,
    amount,
    paymentMethod,
    paymentStatus: "Pending",
    status: "Placed",
  });

  res.json({ success: true, orderId: order.orderId, amount: order.amount });
});

/* POST /api/pay-order */
export const payOrder = asyncHandler(async (req, res) => {
  const { orderId, method } = req.body;
  if (!orderId || !method) return res.status(400).json({ success: false, message: "orderId and method are required" });

  const doc = await Order.findOne({ orderId });
  if (!doc) return res.status(404).json({ success: false, message: "Order not found" });

  doc.paymentMethod = String(method).toUpperCase();
  const isCOD = String(method).toLowerCase() === "cod";
  doc.paymentStatus = isCOD ? "Pending" : "Paid";
  doc.status = isCOD ? "Placed" : "Delivered";
  await doc.save();

  res.json({
    success: true,
    message: "Payment processed",
    order: { orderId: doc.orderId, paymentMethod: doc.paymentMethod, paymentStatus: doc.paymentStatus, status: doc.status }
  });
});

/* GET /api/orders/:userId */
export const getUserOrders = asyncHandler(async (req, res) => {
  const userId = req.user.sub;
  // if (req.user.role !== "admin" && req.user.email !== userId) {
  //   return res.status(403).json({ message: "Forbidden" });
  // }
  const orders = await Order.find({ userId }).sort({ createdAt: -1 });
  res.json(orders);
});

/* GET /api/order/:orderId */
export const getOrderById = asyncHandler(async (req, res) => {
  const order = await Order.findOne({ orderId: req.params.orderId });
  if (!order) return res.status(404).json({ message: "Not found" });
  res.json(order);
});

/* GET /api/order/:id/invoice */
export const getInvoice = asyncHandler(async (req, res) => {
  const order = await Order.findOne({ orderId: req.params.id });
  if (!order) return res.status(404).json({ error: "Order not found" });

  const doc = new PDFDocument();
  res.setHeader("Content-type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename=invoice_${order.orderId}.pdf`);

  doc.fontSize(24).text("Invoice", { align: "center" }).moveDown();
  doc.fontSize(14).text(`Order ID: ${order.orderId}`);
  doc.text(`Date: ${new Date(order.createdAt).toLocaleString()}`);
  doc.text(`Payment: ${order.paymentMethod} (${order.paymentStatus})`).moveDown();

  doc.fontSize(18).text("Items:");
  order.items.forEach((it) => {
    doc.fontSize(12).text(`${it.title} - Qty: ${it.qty} - ₹${it.price * it.qty}`);
  });
  doc.moveDown();
  doc.fontSize(14).text(`Subtotal: ₹${order.amount}`);
  doc.text(`Shipping: ₹${order.shipping ?? 49}`);
  doc.text(`Total: ₹${order.amount + (order.shipping ?? 49)}`);

  doc.end();
  doc.pipe(res);
});

/* POST /api/order/:id/cancel */
export const cancelOrder = asyncHandler(async (req, res) => {
  const order = await Order.findOne({ orderId: req.params.id });
  if (!order) return res.status(404).json({ error: "Order not found" });
  order.status = "Cancelled";
  order.paymentStatus = "Refund Initiated";
  await order.save();
  res.json({ success: true });
});

/* POST /api/order/:id/return */
export const returnOrder = asyncHandler(async (req, res) => {
  const order = await Order.findOne({ orderId: req.params.id });
  if (!order) return res.status(404).json({ error: "Order not found" });
  order.status = "Return Requested";
  order.paymentStatus = "Refund Pending";
  await order.save();
  res.json({ success: true });
});