import express from "express";
import {
  register,
  registerAdmin,
  googleAuth,
  login,
  superAdminLogin,
  getMe,
  updateProfile,
  changePassword,
} from "../controllers/authController.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

router.post("/register", register);
router.post("/register-admin", registerAdmin);
router.post("/google", googleAuth);
router.post("/login", login);
router.post("/super-admin-login", superAdminLogin);
router.get("/me", protect, getMe);
router.put("/profile", protect, updateProfile);
router.put("/change-password", protect, changePassword);

export default router;
