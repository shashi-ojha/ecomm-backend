import mongoose from "mongoose";
import { User } from "../models/User.js";
import { Order } from "../models/Order.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

/* GET /api/admin/stats */
export const getStats = asyncHandler(async (req, res) => {
  const [usersCount, ordersCount] = await Promise.all([
    User.countDocuments({}),
    Order.countDocuments({}),
  ]);

  
  // 🔥 New: locked users (lockoutUntil exists & still in future)
    const lockedUsersCount = await User.countDocuments({
      lockoutUntil: { $ne: null, $gt: new Date() },
    });

  // revenue (gross)
  const [{ revenue = 0 } = {}] = await Order.aggregate([
    { $group: { _id: null, revenue: { $sum: { $add: ["$amount", { $ifNull: ["$shipping", 0] }] } } } },
    { $project: { _id: 0, revenue: 1 } }
  ]);

  // today revenue
  const d0 = new Date(); d0.setHours(0,0,0,0);
  const [{ todayRevenue = 0 } = {}] = await Order.aggregate([
    { $match: { createdAt: { $gte: d0 } } },
    { $group: { _id: null, todayRevenue: { $sum: { $add: ["$amount", { $ifNull: ["$shipping", 0] }] } } } },
    { $project: { _id: 0, todayRevenue: 1 } }
  ]);

  // refunds (simple estimate)
  const [{ refunds = 0 } = {}] = await Order.aggregate([
    { $match: { $or: [{ status: "Cancelled" }, { paymentStatus: { $in: ["Refunded", "Refund Initiated"] } }] } },
    { $group: { _id: null, refunds: { $sum: { $add: ["$amount", { $ifNull: ["$shipping", 0] }] } } } },
    { $project: { _id: 0, refunds: 1 } }
  ]);

  // orders by day (last 7)
  const dayNames = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  function daysAgo(n) { const d=new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate()-n); return d; }
  const sevenStart = daysAgo(6);
  const raw = await Order.aggregate([
    { $match: { createdAt: { $gte: sevenStart } } },
    { $group: {
      _id: { y:{ $year:"$createdAt" }, m:{ $month:"$createdAt" }, d:{ $dayOfMonth:"$createdAt" } },
      count: { $sum: 1 }
    }},
    { $project: { date: { $dateFromParts: { year:"$_id.y", month:"$_id.m", day:"$_id.d" } }, count:1, _id:0 } },
    { $sort: { date: 1 } }
  ]);
  const ordersByDay = [];
  for (let i = 6; i >= 0; i--) {
    const d = daysAgo(i);
    const m = raw.find(r => new Date(r.date).toDateString() === d.toDateString());
    ordersByDay.push({ day: dayNames[d.getDay()], count: m?.count || 0 });
  }

  res.json({ usersCount, ordersCount, lockedUsersCount, revenue, todayRevenue, refunds, growthPct: 0, ordersByDay });
});

/* GET /api/admin/orders */
export const listOrders = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const skip = (page - 1) * limit;

  const { search, status, paymentStatus } = req.query;
  const q = {};
  if (status) q.status = status;
  if (paymentStatus) q.paymentStatus = paymentStatus;
  if (search) {
    const re = new RegExp(String(search), "i");
    q.$or = [{ orderId: re }, { "address.fullName": re }, { userEmail: re }];
  }

  const [items, total] = await Promise.all([
    Order.find(q).sort({ createdAt: -1 }).skip(skip).limit(limit)
      .select("orderId address amount shipping paymentStatus status createdAt userEmail"),
    Order.countDocuments(q),
  ]);

  res.json({ items, page, limit, total });
});

/* PATCH /api/admin/orders/:id/status */
export const updateOrderStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};
  const allowed = ["Placed", "Shipped", "Delivered", "Cancelled"];
  if (!allowed.includes(status)) return res.status(400).json({ message: "Invalid status" });

  const order = await Order.findOneAndUpdate({ orderId: id }, { status }, { new: true })
    .select("orderId status paymentStatus");
  if (!order) return res.status(404).json({ message: "Order not found" });

  res.json({ success: true, order });
});

/* GET /api/admin/users */
export const listUsers = asyncHandler(async (req, res) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  const { search, role, status } = req.query;

  const q = {};

  if (search) {
    const re = new RegExp(String(search), "i");
    q.$or = [{ email: re }, { name: re }];
  }

  if (role === "admin" || role === "user") q.role = role;
  if (status === "active") {
    q.active = true;
    q.lockoutUntil = null;
  }

  if (status === "disabled") {
    q.active = false;
  }

  if (status === "locked") {
    q.lockoutUntil = { $ne: null };
  }

  const [items, total] = await Promise.all([
    User.find(q)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select("_id email name role active createdAt"),
    User.countDocuments(q),
  ]);

  res.json({ items, page, limit, total });
});

/* PATCH /api/admin/users/:id/role */
export const updateUserRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  const id = req.params.id;

  if (!["admin", "user"].includes(role)) {
    return res.status(400).json({ message: "Invalid role" });
  }

  const user = await User.findByIdAndUpdate(id, { role }, { new: true }).select(
    "_id email role active"
  );

  if (!user) return res.status(404).json({ message: "User not found" });

  res.json({ success: true, user });
});

/* PATCH /api/admin/users/:id/status */
export const updateUserStatus = asyncHandler(async (req, res) => {
  const { active } = req.body;
  const id = req.params.id;

  if (typeof active !== "boolean") {
    return res.status(400).json({ message: "active must be boolean" });
  }

  const user = await User.findByIdAndUpdate(id, { active }, { new: true }).select(
    "_id email role active"
  );

  if (!user) return res.status(404).json({ message: "User not found" });

  res.json({ success: true, user });
});

export const unlockUser = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const user = await User.findByIdAndUpdate(id, {
    failedAttempts: 0,
    lockoutUntil: null
  }, { new: true }).select("_id email name role active failedAttempts lockoutUntil");

  if (!user) return res.status(404).json({ message: "User not found" });

  res.json({ success: true, user });
});
