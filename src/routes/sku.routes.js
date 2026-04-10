import { Router } from "express";
import {
  getSkus,
  addSku,
  updateSku,
  deleteSku,
    generateSkuCombinations
} from "../controllers/sku.controller.js";

import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/", getSkus);
router.post("/", requireAuth, requireRole("admin"), addSku);
router.patch("/:id", requireAuth, requireRole("admin"), updateSku);
router.delete("/:id", requireAuth, requireRole("admin"), deleteSku);
router.post("/generate", requireAuth, requireRole("admin"), generateSkuCombinations);

export default router;