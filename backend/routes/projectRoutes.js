import express from "express";
import {
  getProjects,
  getProjectById,
  createProject,
  updateProject,
  deleteProject,
  addTeamMember,
  removeTeamMember,
  addAttachment,
  updateProjectSchema,
  getProjectClients,
  createProjectClient,
  updateProjectClientStage,
  getProjectClientFollowUps,
  logProjectClientFollowUp,
} from "../controllers/projectController.js";
import { protect } from "../middleware/auth.js";
import { validateObjectIdParam } from "../middleware/validate.js";

const router = express.Router();

router.use(protect);

router.route("/")
  .get(getProjects)
  .post(createProject);

router.route("/:id")
  .all(validateObjectIdParam("id"))
  .get(getProjectById)
  .put(updateProject)
  .delete(deleteProject);

router.put("/:id/schema", validateObjectIdParam("id"), updateProjectSchema);
router.route("/:id/clients")
  .all(validateObjectIdParam("id"))
  .get(getProjectClients)
  .post(createProjectClient);
router.patch(
  "/:id/clients/:clientId/stage",
  validateObjectIdParam("id"),
  validateObjectIdParam("clientId"),
  updateProjectClientStage
);
router.route("/:id/clients/:clientId/followups")
  .all(validateObjectIdParam("id"), validateObjectIdParam("clientId"))
  .get(getProjectClientFollowUps)
  .post(logProjectClientFollowUp);

router.post("/:id/members", validateObjectIdParam("id"), addTeamMember);
router.delete("/:id/members/:userId", validateObjectIdParam("id"), validateObjectIdParam("userId"), removeTeamMember);
router.post("/:id/attachments", validateObjectIdParam("id"), addAttachment);

export default router;
