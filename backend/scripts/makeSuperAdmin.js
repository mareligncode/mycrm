import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import User from "../models/User.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config();

const email = process.argv[2]?.trim().toLowerCase();

if (!email) {
  console.error("Usage: node scripts/makeSuperAdmin.js <user-email>");
  process.exit(1);
}

try {
  await connectDB();
  const user = await User.findOneAndUpdate(
    { email },
    { $set: { role: "super_admin", status: "active", permissions: ["all"] } },
    { new: true }
  );

  if (!user) {
    console.error(`No user found with email: ${email}`);
    process.exit(1);
  }

  console.log(`✅ Updated ${user.email} to role: ${user.role}`);
} catch (err) {
  console.error("Failed to promote user:", err.message);
  process.exit(1);
} finally {
  await mongoose.disconnect();
}
