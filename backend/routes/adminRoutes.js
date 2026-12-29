import express from "express";
import {
  getAdminOverview,
  getAdminUsers,
  createAdminUser,
  updateAdminUser,
  deleteAdminUser,
  getAdminProjects,
  deleteAdminProject,
  getAdminClients,
  deleteAdminClient,
  getAdminInvitations,
  revokeAdminInvitation,
} from "../controllers/adminController.js";
import { protect } from "../middleware/auth.js";
import { authorize } from "../middleware/roles.js";
import { validateObjectIdParam } from "../middleware/validate.js";

const router = express.Router();

router.use(protect, authorize("super_admin"));

router.get("/overview", getAdminOverview);

router.get("/users", getAdminUsers);
router.post("/users", createAdminUser);
router.put("/users/:id", validateObjectIdParam("id"), updateAdminUser);
router.delete("/users/:id", validateObjectIdParam("id"), deleteAdminUser);

router.get("/projects", getAdminProjects);
router.delete("/projects/:id", validateObjectIdParam("id"), deleteAdminProject);

router.get("/clients", getAdminClients);
router.delete("/clients/:id", validateObjectIdParam("id"), deleteAdminClient);

router.get("/invitations", getAdminInvitations);
router.put("/invitations/:id/revoke", validateObjectIdParam("id"), revokeAdminInvitation);

export default router;
