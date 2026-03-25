import bcrypt from "bcrypt";
import crypto from "crypto";
import { User } from "../models/User.js";
import { DeviceToken } from "../models/DeviceToken.js";
import { sendMagicLink, sendOTP, sendPasswordReset } from "../utils/email.js";
import {
  signAccessToken,
  signRefreshToken,
  verifyToken
} from "../utils/tokens.js";

/* ---------------------------
   Cookie helpers
---------------------------- */
const REFRESH_COOKIE = "refreshToken";
const DEVICE_COOKIE = "deviceToken";

// dev defaults; for production set secure:true & sameSite:"none" (HTTPS)
function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: false,
    sameSite: "lax",
    path: "/api/auth",
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7d
  });
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE, { path: "/api/auth" });
}

function setDeviceCookie(res, token) {
  res.cookie(DEVICE_COOKIE, token, {
    httpOnly: true,
    secure: false,
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30d
  });
}

function clearDeviceCookie(res) {
  res.clearCookie(DEVICE_COOKIE, { path: "/" });
}

/* ---------------------------
   Device token helpers
---------------------------- */
async function createDeviceToken(userId, req, res) {
  const token = crypto.randomBytes(48).toString("hex");
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await DeviceToken.create({
    userId,
    token,
    deviceInfo: req.headers["user-agent"] || "",
    expiresAt,
  });
  setDeviceCookie(res, token);
}

async function maybeAutoLoginTrustedDevice(user, req, res) {
  const deviceToken = req.cookies?.[DEVICE_COOKIE];
  if (!deviceToken) return null;

  const entry = await DeviceToken.findOne({
    userId: user._id.toString(),
    token: deviceToken,
    expiresAt: { $gt: new Date() },
  });

  if (!entry) return null;

  // Issue fresh session (access + refresh)
  const accessToken = signAccessToken(
    { sub: user._id.toString(), email: user.email, role: user.role },
    process.env.JWT_ACCESS_SECRET,
    process.env.JWT_ACCESS_EXPIRES
  );

  const refreshToken = signRefreshToken(
    { sub: user._id.toString() },
    process.env.JWT_REFRESH_SECRET,
    process.env.JWT_REFRESH_EXPIRES
  );

  user.refreshToken = refreshToken;
  await user.save();
  setRefreshCookie(res, refreshToken);

  return { accessToken, user };
}

/* =====================
   REGISTER
===================== */
export const register = async (req, res) => {
  try {
    const { email, password, name = "", rememberDevice } = req.body;
    if (!email || !password)
      return res.status(400).json({ message: "Email & password required" });

    const exists = await User.findOne({ email });
    if (exists) return res.status(409).json({ message: "Email already registered" });

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ email, passwordHash, name });

    const accessToken = signAccessToken(
      { sub: user._id.toString(), email: user.email, role: user.role },
      process.env.JWT_ACCESS_SECRET,
      process.env.JWT_ACCESS_EXPIRES
    );

    const refreshToken = signRefreshToken(
      { sub: user._id.toString() },
      process.env.JWT_REFRESH_SECRET,
      process.env.JWT_REFRESH_EXPIRES
    );

    user.refreshToken = refreshToken;
    await user.save();

    setRefreshCookie(res, refreshToken);
    if (rememberDevice) await createDeviceToken(user._id.toString(), req, res);

    res.json({
      accessToken,
      user: { id: user._id, email: user.email, name: user.name, role: user.role },
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: "Register failed" });
  }
};

/* =====================
   LOGIN (Password)
===================== */
export const login = async (req, res) => {
  try {
    const { email, password, rememberDevice } = req.body;

    const user = await User.findOne({ email });
    if (!user)
      return res.status(401).json({ message: "Invalid credentials" });

    // 🚨 Check lockout
    if (user.lockoutUntil && user.lockoutUntil > new Date()) {
      const minutes = Math.ceil((user.lockoutUntil - new Date()) / 60000);
      return res.status(423).json({
        message: `Account locked. Try again in ${minutes} minutes.`,
      });
    }

    const ok = await bcrypt.compare(password, user.passwordHash);

    if (!ok) {
      user.failedAttempts += 1;

      // 🚨 Lock account if threshold exceeded
      if (user.failedAttempts >= process.env.MAX_FAILED_ATTEMPTS) {
        user.lockoutUntil = new Date(Date.now() + process.env.LOCKOUT_MINUTES * 60000);
      }

      await user.save();
      return res.status(401).json({ message: "Invalid credentials" });
    }

    // 🚨 Reset lockout counters on success
    user.failedAttempts = 0;
    user.lockoutUntil = null;

    const accessToken = signAccessToken(
      { sub: user._id.toString(), email: user.email, role: user.role },
      process.env.JWT_ACCESS_SECRET,
      process.env.JWT_ACCESS_EXPIRES
    );

    const refreshToken = signRefreshToken(
      { sub: user._id.toString() },
      process.env.JWT_REFRESH_SECRET,
      process.env.JWT_REFRESH_EXPIRES
    );

    user.refreshToken = refreshToken;
    await user.save();

    setRefreshCookie(res, refreshToken);
    if (rememberDevice) await createDeviceToken(user._id.toString(), req, res);

    res.json({
      accessToken,
      user: { id: user._id, email: user.email, name: user.name, role: user.role },
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Login failed" });
  }
};

/* =====================
   REFRESH TOKEN
===================== */
export const refresh = async (req, res) => {
  try {
    const token = req.cookies?.[REFRESH_COOKIE];
    if (!token) return res.status(401).json({ message: "Missing refresh token" });

    const decoded = verifyToken(token, process.env.JWT_REFRESH_SECRET);
    const user = await User.findById(decoded.sub);
    if (!user || user.refreshToken !== token)
      return res.status(401).json({ message: "Invalid refresh token" });

    const newRefresh = signRefreshToken(
      { sub: user._id.toString() },
      process.env.JWT_REFRESH_SECRET,
      process.env.JWT_REFRESH_EXPIRES
    );

    user.refreshToken = newRefresh;
    await user.save();

    const newAccess = signAccessToken(
      { sub: user._id.toString(), email: user.email, role: user.role },
      process.env.JWT_ACCESS_SECRET,
      process.env.JWT_ACCESS_EXPIRES
    );

    setRefreshCookie(res, newRefresh);
    res.json({ accessToken: newAccess });
  } catch (e) {
    console.error(e);
    res.status(401).json({ message: "Could not refresh" });
  }
};

/* =====================
   LOGOUT
===================== */
export const logout = async (req, res) => {
  try {
    const token = req.cookies?.[REFRESH_COOKIE];
    if (token) {
      const decoded = verifyToken(token, process.env.JWT_REFRESH_SECRET);
      const user = await User.findById(decoded.sub);
      if (user) {
        user.refreshToken = "";
        await user.save();
      }
    }
  } catch {}
  clearRefreshCookie(res);
  clearDeviceCookie(res);
  res.json({ success: true });
};

/* =====================
   ME
===================== */
export const me = async (req, res) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) return res.status(401).json({ message: "Missing access token" });

  try {
    const decoded = verifyToken(token, process.env.JWT_ACCESS_SECRET);
    const user = await User.findById(decoded.sub).select("_id email name role");
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json({ user });
  } catch {
    res.status(401).json({ message: "Invalid or expired token" });
  }
};

/* =====================
   MAGIC LINK SEND
   - If trusted device → auto-login (returns {accessToken,user})
   - Else → send link
===================== */
export const magicSend = async (req, res) => {
  try {
    const { email, rememberDevice } = req.body || {};
    if (!email) return res.status(400).json({ message: "Email required" });

    /* ------------------------------------------------
       1️⃣ Load user first (required for lockout)
    ------------------------------------------------ */
    let user = await User.findOne({ email });

    // auto-create passwordless users
    if (!user) {
      user = await User.create({ email, passwordHash: "", name: "" });
    }

    /* ------------------------------------------------
       2️⃣ Lockout check BEFORE sending magic link
    ------------------------------------------------ */
    if (user.lockoutUntil && user.lockoutUntil > new Date()) {
      const minutes = Math.ceil((user.lockoutUntil - new Date()) / 60000);
      return res.status(423).json({
        message: `Account locked. Try again in ${minutes} minutes.`,
      });
    }

    /* ------------------------------------------------
       3️⃣ Check if device is trusted → auto-login
    ------------------------------------------------ */
    const auto = await maybeAutoLoginTrustedDevice(user, req, res);
    if (auto) {
      // Reset failed attempts because this login is valid
      user.failedAttempts = 0;
      user.lockoutUntil = null;
      await user.save();

      return res.json(auto); // contains { accessToken, user }
    }

    /* ------------------------------------------------
       4️⃣ Generate magic link token
    ------------------------------------------------ */
    const token = crypto.randomBytes(32).toString("hex");

    magicLinks.set(token, {
      email,
      expiresAt: Date.now() + 10 * 60 * 1000, // 10 minutes
    });

    const link =
      `${process.env.FRONTEND_ORIGIN || "http://localhost:5173"}` +
      `/auth/magic?token=${token}`;

    /* ------------------------------------------------
       5️⃣ Send magic link email
    ------------------------------------------------ */
    try {
      await sendMagicLink(email, link);
    } catch (err) {
      // Dev fallback if SMTP blocked
      if (String(process.env.DEV_RETURN_MAGIC_LINK) === "true") {
        return res.json({ success: true, devLink: link });
      }
      console.error(err);
      return res.status(500).json({ message: "Could not send magic link" });
    }

    /* ------------------------------------------------
       6️⃣ Successful send →
          Increase failedAttempts only on magicVerify,
          NOT here — this is a valid request.
    ------------------------------------------------ */

    res.json({ success: true, message: "Magic link sent" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Magic link request failed" });
  }
};

/* =====================
   MAGIC LINK VERIFY
   - Issues session
   - If rememberDevice → creates device token
===================== */
export const magicVerify = async (req, res) => {
  try {
    const { token, rememberDevice } = req.body || {};

    // 1️⃣ Validate token entry
    const entry = magicLinks.get(token);
    if (!entry) return res.status(400).json({ message: "Invalid link" });

    if (Date.now() > entry.expiresAt) {
      magicLinks.delete(token);
      return res.status(400).json({ message: "Link expired" });
    }

    // 2️⃣ Load user BEFORE doing any lockout check
    const user = await User.findOne({ email: entry.email });
    if (!user) return res.status(404).json({ message: "User not found" });

    // 3️⃣ Check lockout
    if (user.lockoutUntil && user.lockoutUntil > new Date()) {
      const minutes = Math.ceil((user.lockoutUntil - new Date()) / 60000);
      return res.status(423).json({
        message: `Account locked. Try again in ${minutes} minutes.`,
      });
    }

    // Token is valid → remove it
    magicLinks.delete(token);

    // 4️⃣ Reset failed attempts + unlock account
    user.failedAttempts = 0;
    user.lockoutUntil = null;

    // 5️⃣ Generate access token
    const accessToken = signAccessToken(
      {
        sub: user._id.toString(),
        email: user.email,
        role: user.role
      },
      process.env.JWT_ACCESS_SECRET,
      process.env.JWT_ACCESS_EXPIRES
    );

    // 6️⃣ Generate refresh token
    const refreshToken = signRefreshToken(
      { sub: user._id.toString() },
      process.env.JWT_REFRESH_SECRET,
      process.env.JWT_REFRESH_EXPIRES
    );

    user.refreshToken = refreshToken;
    await user.save();

    // 7️⃣ Set refresh cookie
    setRefreshCookie(res, refreshToken);

    // 8️⃣ Remember device (trusted login)
    if (rememberDevice) {
      await createDeviceToken(user._id.toString(), req, res);
    }

    // 9️⃣ Return full session
    res.json({
      accessToken,
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
        name: user.name
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Magic link verification failed" });
  }
};

/* =====================
   OTP SEND
   - If trusted device → auto-login (returns {accessToken,user})
   - Else → send OTP
===================== */
export const otpSend = async (req, res) => {
  const { email } = req.body || {};
  if (!email) return res.status(400).json({ message: "Email required" });

  let user = await User.findOne({ email });
  if (!user) user = await User.create({ email, passwordHash: "" });

  // Auto-login on trusted device
  const auto = await maybeAutoLoginTrustedDevice(user, req, res);
  if (auto) return res.json(auto);

  const otp = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = Date.now() + 5 * 60 * 1000; // 5m
  otps.set(email, { otp, expiresAt });

  try {
    await sendOTP(email, otp);
  } catch (e) {
    if (String(process.env.DEV_RETURN_OTP) === "true") {
      return res.json({ success: true, devOtp: otp });
    }
    console.error(e);
    return res.status(500).json({ message: "Could not send OTP" });
  }

  res.json({ success: true });
};

/* =====================
   OTP VERIFY
   - Issues session
   - If rememberDevice → creates device token
===================== */
export const otpVerify = async (req, res) => {
  try {
    const { email, otp, rememberDevice } = req.body || {};

    // Lookup user first (NEEDED for lockout)
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found" });

    /* ------------------------------------------------
       1️⃣ CHECK IF ACCOUNT IS LOCKED
    ------------------------------------------------ */
    if (user.lockoutUntil && user.lockoutUntil > new Date()) {
      const minutes = Math.ceil((user.lockoutUntil - new Date()) / 60000);
      return res.status(423).json({
        message: `Account locked. Try again in ${minutes} minutes.`,
      });
    }

    /* ------------------------------------------------
       2️⃣ CHECK IF OTP EXISTS
    ------------------------------------------------ */
    const entry = otps.get(email);
    if (!entry) {
      user.failedAttempts += 1;

      // Check threshold
      if (user.failedAttempts >= Number(process.env.MAX_FAILED_ATTEMPTS || 5)) {
        user.lockoutUntil = new Date(Date.now() + Number(process.env.LOCKOUT_MINUTES || 15) * 60000);
      }

      await user.save();
      return res.status(400).json({ message: "OTP not sent" });
    }

    /* ------------------------------------------------
       3️⃣ CHECK IF OTP MATCHES
    ------------------------------------------------ */
    if (entry.otp !== otp) {
      user.failedAttempts += 1;

      // Lock if needed
      if (user.failedAttempts >= Number(process.env.MAX_FAILED_ATTEMPTS || 5)) {
        user.lockoutUntil = new Date(Date.now() + Number(process.env.LOCKOUT_MINUTES || 15) * 60000);
      }

      await user.save();
      return res.status(400).json({ message: "Invalid OTP" });
    }

    /* ------------------------------------------------
       4️⃣ EXPIRED OTP
    ------------------------------------------------ */
    if (Date.now() > entry.expiresAt) {
      otps.delete(email);
      return res.status(400).json({ message: "OTP expired" });
    }

    // OTP is valid: remove it
    otps.delete(email);

    /* ------------------------------------------------
       5️⃣ RESET FAILED ATTEMPTS + CLEAR LOCKOUT
    ------------------------------------------------ */
    user.failedAttempts = 0;
    user.lockoutUntil = null;

    /* ------------------------------------------------
       6️⃣ ISSUE TOKENS
    ------------------------------------------------ */
    const accessToken = signAccessToken(
      { sub: user._id.toString(), email: user.email, role: user.role },
      process.env.JWT_ACCESS_SECRET,
      process.env.JWT_ACCESS_EXPIRES
    );

    const refreshToken = signRefreshToken(
      { sub: user._id.toString() },
      process.env.JWT_REFRESH_SECRET,
      process.env.JWT_REFRESH_EXPIRES
    );

    user.refreshToken = refreshToken;
    await user.save();

    setRefreshCookie(res, refreshToken);

    /* ------------------------------------------------
       7️⃣ REMEMBER DEVICE (TRUSTED DEVICE)
    ------------------------------------------------ */
    if (rememberDevice) {
      await createDeviceToken(user._id.toString(), req, res);
    }

    return res.json({ accessToken, user });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "OTP verification failed" });
  }
};

export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ message: "Email required" });

    const user = await User.findOne({ email });
    if (!user) return res.json({ success: true }); // do not reveal accounts

    // generate raw token
    const rawToken = crypto.randomBytes(32).toString("hex");
    const hashedToken = crypto.createHash("sha256").update(rawToken).digest("hex");

    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpires = Date.now() + 30 * 60 * 1000; // 30 minutes
    await user.save();

    const link = `${process.env.FRONTEND_ORIGIN}/auth/reset-password?token=${rawToken}`;

    await sendPasswordReset(email, link);

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to send password reset email" });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const { token, password } = req.body;
    if (!token || !password)
      return res.status(400).json({ message: "Token and password required" });

    const hashedToken = crypto.createHash("sha256").update(token).digest("hex");

    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: Date.now() },
    });

    if (!user) return res.status(400).json({ message: "Invalid or expired reset link" });

    user.passwordHash = await bcrypt.hash(password, 10);
    user.resetPasswordToken = "";
    user.resetPasswordExpires = null;
    await user.save();

    res.json({ success: true, message: "Password reset successful" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to reset password" });
  }
};

export const updateProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.sub);
    user.name = req.body.name ?? user.name;
    user.phone = req.body.phone ?? user.phone;
    await user.save();

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ message: "Update failed" });
  }
};
/* ---------------------------
   In-memory stores (dev)
   - For production: move to Redis/Mongo with TTL
---------------------------- */
const magicLinks = new Map(); // token -> { email, expiresAt }
const otps = new Map();       // email -> { otp, expiresAt }