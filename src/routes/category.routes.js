import { Router } from "express";

import { getCategories, addCategory } from "../controllers/category.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/", getCategories);
router.post("/", requireAuth, requireRole("admin"), addCategory);

export default router;