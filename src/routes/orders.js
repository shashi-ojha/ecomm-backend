import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import {
  createOrder, payOrder, getUserOrders, getOrderById,
  getInvoice, cancelOrder, returnOrder
} from "../controllers/order.controller.js";

const router = Router();

router.post("/create-order", requireAuth, createOrder);
router.post("/pay-order", requireAuth, payOrder);
router.get("/orders/me", requireAuth, getUserOrders);
router.get("/order/:orderId", requireAuth, getOrderById);
router.get("/order/:id/invoice", getInvoice);
router.post("/order/:id/cancel", requireAuth, cancelOrder);
router.post("/order/:id/return", requireAuth, returnOrder);

export default router;