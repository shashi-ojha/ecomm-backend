import { Router } from "express";
import {
  getVariants,
  addVariant,
  updateVariant,
  deleteVariant
} from "../controllers/variant.controller.js";

import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/", getVariants);
router.post("/", requireAuth, requireRole("admin"), addVariant);
router.patch("/:id", requireAuth, requireRole("admin"), updateVariant);
router.delete("/:id", requireAuth, requireRole("admin"), deleteVariant);

export default router;