import { Router } from "express";
import { getStats, listOrders, updateOrderStatus, listUsers, updateUserRole, updateUserStatus, unlockUser} from "../controllers/admin.controller.js";
// If you add Users admin later, import listUsers, setUserRole, setUserStatus

const router = Router();

router.get("/stats", getStats);
router.get("/orders", listOrders);
router.patch("/orders/:id/status", updateOrderStatus);

router.get("/users", listUsers);
router.patch("/users/:id/role", updateUserRole);
router.patch("/users/:id/status", updateUserStatus);

router.patch("/users/:id/unlock", unlockUser);


export default router;