import express from "express";
import {
  createInvitation,
  getInvitations,
  revokeInvitation,
  verifyInvitation,
  acceptInvitation,
} from "../controllers/invitationController.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

// Public routes for accepting invitations
router.get("/verify/:token", verifyInvitation);
router.get("/verify", verifyInvitation);
router.post("/accept", acceptInvitation);

// Protected routes (available to all authenticated users)
router.use(protect);
router.route("/")
  .post(createInvitation)
  .get(getInvitations);

router.put("/:id/revoke", revokeInvitation);

export default router;
