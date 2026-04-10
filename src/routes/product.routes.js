import { Router } from "express";
import {
  createProduct, getProducts, getProductById, updateProduct, deleteProduct
} from "../controllers/product.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/", getProducts);
router.get("/:id", getProductById);

router.post("/", createProduct);
router.patch("/:id", requireAuth, requireRole("admin"), updateProduct);
router.delete("/:id", requireAuth, requireRole("admin"), deleteProduct);

export default router;