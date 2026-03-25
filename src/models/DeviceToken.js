import mongoose from "mongoose";

const deviceTokenSchema = new mongoose.Schema({
  userId: { type: String, index: true, required: true },
  token: { type: String, index: true, required: true },
  deviceInfo: { type: String, default: "" },
  expiresAt: { type: Date, index: true, required: true },
}, { timestamps: true });

// TTL on expiresAt (Mongo will auto delete after expiry)
deviceTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const DeviceToken =
  mongoose.models.DeviceToken || mongoose.model("DeviceToken", deviceTokenSchema);