import { Router } from "express";
import {
  register,
  login,
  refresh,
  logout,
  me,
  magicSend,
  magicVerify,
  otpSend,
  otpVerify,
  forgotPassword, 
  resetPassword,
  updateProfile
} from "../controllers/auth.controller.js";
import { addAddress, getAddresses, deleteAddress, setDefaultAddress, updateAddress } from "../controllers/address.controller.js";

import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.post("/register", register);
router.post("/login", login);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.get("/me", me);

// magic link
router.post("/magic/send", magicSend);
router.post("/magic/verify", magicVerify);

// OTP
router.post("/otp/send", otpSend);
router.post("/otp/verify", otpVerify);

// Password Reset Routes

router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);

// Saved Address System

router.get("/addresses", requireAuth, getAddresses);
router.post("/addresses", requireAuth, addAddress);
router.delete("/addresses/:id", requireAuth, deleteAddress);
router.patch("/addresses/:id/default", requireAuth, setDefaultAddress);

router.patch("/update-profile", requireAuth, updateProfile);
router.patch("/addresses/:id", requireAuth, updateAddress);


export default router;