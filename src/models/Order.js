import mongoose from "mongoose";

const orderSchema = new mongoose.Schema({
  orderId: { type: String, index: true },
  userId:  { type: String, index: true },              // store User._id string
  userEmail: { type: String, default: "" },            // optional for admin search
  items: Array,
  address: Object,
  paymentMethod: String,
  paymentStatus: { type: String, index: true },        // "Paid" | "Pending" | "Failed"
  amount: Number,                                      // subtotal
  shipping: { type: Number, default: 49 },
  status: { type: String, default: "Placed", index: true }, // "Placed" | "Shipped" | ...
  shipmentId: { type: String, default: () => "TRK" + Math.floor(10000000 + Math.random() * 90000000) },
  createdAt: { type: Date, default: Date.now, index: true },
});

orderSchema.index({ orderId: 1 });
orderSchema.index({ status: 1, paymentStatus: 1, createdAt: -1 });

export const Order = mongoose.models.Order || mongoose.model("Order", orderSchema);