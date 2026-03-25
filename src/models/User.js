import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    email: { type: String, unique: true, required: true, index: true },
    passwordHash: { type: String, required: false, default: "" },
    name: { type: String, default: "" },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    active: { type: Boolean, default: true, index: true },

    refreshToken: { type: String, default: "" },
    totpEnabled: { type: Boolean, default: false },
    totpSecret: { type: String, default: "" },
    
    failedAttempts: { type: Number, default: 0 },
    lockoutUntil: { type: Date, default: null },
    resetPasswordToken: { type: String, default: "" },
    resetPasswordExpires: { type: Date, default: null },

    addresses: [
    {
      fullName: String,
      phone: String,
      pincode: String,
      state: String,
      city: String,
      addressLine1: String,
      addressLine2: String,
      landmark: String,
      tag: String,             // Home / Work / Other
      isDefault: { type: Boolean, default: false }
    }
  ],
  },
  { timestamps: true }
);

userSchema.index({ createdAt: -1 });

export const User = mongoose.model("User", userSchema);