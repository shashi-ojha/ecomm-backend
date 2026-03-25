import mongoose from "mongoose";
import bcrypt from "bcrypt";
import dotenv from "dotenv";
import { User } from "../src/models/User.js";

dotenv.config();

const email = "admin@example.com";
const plainPassword = "123456"; // change if needed

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });

let user = await User.findOne({ email });
if (!user) {
  const passwordHash = await bcrypt.hash(plainPassword, 10);
  user = await User.create({
    email,
    passwordHash,
    name: "Site Admin",
    role: "admin",
  });
  console.log("✅ Admin user created:", user.email);
} else {
  user.role = "admin";
  await user.save();
  console.log("✅ Existing user promoted to admin:", user.email);
}

await mongoose.disconnect();
process.exit(0);