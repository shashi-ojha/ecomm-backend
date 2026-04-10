import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";

import { corsOptions } from "./config/cors.js";
import authRoutes from "./routes/auth.js";
import orderRoutes from "./routes/orders.js";
import adminRoutes from "./routes/admin.js";
import { requireAuth, requireRole } from "./middleware/auth.js";
import { notFound, errorHandler } from "./middleware/error.js";
import productRoutes from "./routes/product.routes.js";
import categoryRoutes from "./routes/category.routes.js";
import skuRoutes from "./routes/sku.routes.js";
import variantRoutes from "./routes/variant.routes.js";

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

/* Product and Categories */
app.use("/api/products", productRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/skus", skuRoutes);


app.use("/api/variants", variantRoutes);
app.use("/api/skus", skuRoutes);

/* 404 + error handler */
app.use(notFound);
app.use(errorHandler);