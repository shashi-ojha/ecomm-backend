import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";

import { corsOptions } from "./config/cors.js";
import authRoutes from "./routes/auth.js";
import orderRoutes from "./routes/orders.js";
import adminRoutes from "./routes/admin.js";
import { requireAuth, requireRole } from "./middleware/auth.js";
import { notFound, errorHandler } from "./middleware/error.js";

export const app = express();

/* Global middleware */
app.use(cors(corsOptions));
app.use(cookieParser());
app.use(express.json()); // replaces bodyParser.json()

/* Health */
app.get("/api/health", (req, res) => res.json({ ok: true }));

/* Public / auth */
app.use("/api/auth", authRoutes);

/* Orders (user) */
app.use("/api", orderRoutes); // contains /create-order, /pay-order, /orders/:userId, /order/:orderId, /order/:id/invoice, cancel/return

/* Admin (RBAC) */
app.use("/api/admin", requireAuth, requireRole("admin"), adminRoutes);

/* 404 + error handler */
app.use(notFound);
app.use(errorHandler);