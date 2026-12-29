import Project from "../models/Project.js";
import Client from "../models/Client.js";
import FollowUp from "../models/FollowUp.js";
import { escapeRegex, parsePagination } from "../middleware/validate.js";
import { logActivity } from "../utils/activityLogger.js";
import { broadcastNotification, createNotification } from "../utils/notificationService.js";
import { sendTelegramMessage, shouldDispatchTelegramEvent } from "../utils/telegramService.js";
import {
  normalizeClientStages,
  normalizeCustomFields,
  validateAndCoerceCustomValues,
} from "../utils/projectSchema.js";
import { buildAccessibleProjectFilter, canAccessProject } from "../utils/projectAccess.js";

export const normalizeProjectPayload = (body = {}) => {
  const normalized = { ...body };

  if (Array.isArray(normalized.clients)) {
    const uniqueClients = [
      ...new Set(
        normalized.clients
          .map((c) => (typeof c === "object" && c?._id ? String(c._id) : String(c || "")))
          .filter(Boolean)
      ),
    ];
    normalized.clients = uniqueClients;
    if (uniqueClients.length > 0) {
      if (!normalized.client || !uniqueClients.includes(String(normalized.client))) {
        normalized.client = uniqueClients[0];
      }
    } else {
      delete normalized.client;
    }
  } else if (normalized.client) {
    const primaryId =
      typeof normalized.client === "object" && normalized.client?._id
        ? String(normalized.client._id)
        : String(normalized.client);
    normalized.client = primaryId;
    normalized.clients = [primaryId];
  }

  if (normalized.budget !== undefined && (typeof normalized.budget !== "object" || normalized.budget === null)) {
    normalized.budget = { amount: Number(normalized.budget) || 0 };
  }

  if (Array.isArray(normalized.teamMembers)) {
    normalized.teamMembers = normalized.teamMembers
      .map((member) => {
        if (!member) return null;
        if (typeof member === "string") return { user: member };
        if (member.user) return member;
        return null;
      })
      .filter(Boolean);
  }

  if (normalized.clientStages !== undefined) {
    normalized.clientStages = normalizeClientStages(normalized.clientStages);
  }

  if (normalized.customFields !== undefined) {
    normalized.customFields = normalizeCustomFields(normalized.customFields);
  }

  return normalized;
};

// @desc    Get all projects with filters and pagination
// @route   GET /api/projects
// @access  Private
export const getProjects = async (req, res, next) => {
  try {
    const {
      client,
      status,
      category,
      priority,
      projectManager,
      search,
      page = 1,
      limit = 20,
      sortBy = "createdAt",
      sortOrder = "desc",
    } = req.query;

    const query = {};
    const andConditions = [buildAccessibleProjectFilter(req.user._id)];

    if (client) {
      andConditions.push({ $or: [{ client }, { clients: client }] });
    }
    if (status) query.status = status;
    if (category) query.category = category;
    if (priority) query.priority = priority;
    if (projectManager) query.projectManager = projectManager;

    if (search) {
      const safeSearch = new RegExp(escapeRegex(search), "i");
      andConditions.push({
        $or: [
          { projectName: safeSearch },
          { projectCode: safeSearch },
          { description: safeSearch },
        ],
      });
    }

    if (andConditions.length > 0) {
      query.$and = andConditions;
    }

    const { page: pageNum, limit: limitNum, skip } = parsePagination({ page, limit });

    const sort = { [sortBy]: sortOrder === "asc" ? 1 : -1 };

    const total = await Project.countDocuments(query);
    const projects = await Project.find(query)
      .populate("client", "clientName companyName email phone status")
      .populate("clients", "clientName companyName email phone status")
      .populate("projectManager", "firstName lastName email avatar")
      .populate("teamMembers.user", "firstName lastName email avatar role")
      .sort(sort)
      .skip(skip)
      .limit(limitNum);

    res.status(200).json({
      success: true,
      count: projects.length,
      total,
      totalPages: Math.ceil(total / limitNum),
      currentPage: pageNum,
      data: projects,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single project details
// @route   GET /api/projects/:id
// @access  Private
export const getProjectById = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id)
      .populate("client", "clientName companyName email phone contacts address status")
      .populate("clients", "clientName companyName email phone status")
      .populate("projectManager", "firstName lastName email avatar phone")
      .populate("teamMembers.user", "firstName lastName email avatar role department")
      .populate("attachments.uploadedBy", "firstName lastName")
      .populate("createdBy", "firstName lastName");

    if (!project) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }
    if (!canAccessProject(project, req.user._id)) {
      return res.status(403).json({ success: false, message: "Not authorized to access this project" });
    }

    res.status(200).json({ success: true, data: project });
  } catch (error) {
    next(error);
  }
};

// @desc    Create new project
// @route   POST /api/projects
// @access  Private
export const createProject = async (req, res, next) => {
  try {
    const projectData = {
      ...normalizeProjectPayload(req.body),
      createdBy: req.user._id,
    };

    const project = await Project.create(projectData);
    await project.populate("client", "clientName companyName email phone status");
    await project.populate("clients", "clientName companyName email phone status");
    await project.populate("teamMembers.user", "firstName lastName email avatar role");

    await logActivity({
      action: "create_project",
      description: `Project "${project.projectName}" (${project.projectCode}) created`,
      performedBy: req.user._id,
      entityType: "project",
      entityId: project._id,
    });

    if (project.projectManager) {
      await createNotification({
        recipient: project.projectManager,
        title: "Assigned as Project Manager",
        message: `You were assigned as Project Manager for "${project.projectName}".`,
        type: "new_project",
        channels: ["in_app"],
        entityType: "project",
        entityId: project._id,
      });
    }

    if (project.teamMembers && project.teamMembers.length > 0) {
      const memberIds = project.teamMembers.map((m) => m.user);
      await broadcastNotification({
        recipients: memberIds,
        title: "Assigned to Project",
        message: `You have been added as a team member to project "${project.projectName}".`,
        type: "task_assigned",
        channels: ["in_app"],
        entityType: "project",
        entityId: project._id,
      });
    }

    if (await shouldDispatchTelegramEvent("newProject")) {
      await sendTelegramMessage(
        `🚀 *New Project Created*\n\n*Project:* ${project.projectName} (${project.projectCode})\n*Category:* ${project.category}\n*Priority:* ${project.priority}\n*Deadline:* ${project.deadline ? new Date(project.deadline).toLocaleDateString() : "TBD"}`
      );
    }

    res.status(201).json({ success: true, data: project });
  } catch (error) {
    next(error);
  }
};

// @desc    Update project
// @route   PUT /api/projects/:id
// @access  Private
export const updateProject = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }
    if (!canAccessProject(project, req.user._id)) {
      return res.status(403).json({ success: false, message: "Not authorized to update this project" });
    }

    const previousStatus = project.status;
    const beforeState = project.toObject();

    Object.assign(project, normalizeProjectPayload(req.body));

    if (req.body.status === "completed" && previousStatus !== "completed") {
      project.completedAt = new Date();
      project.progress = 100;

      if (await shouldDispatchTelegramEvent("projectCompleted")) {
        await sendTelegramMessage(
          `🎉 *Project Completed!*\n\n*Project:* ${project.projectName} (${project.projectCode})\n*Completed On:* ${new Date().toLocaleDateString()}`
        );
      }
    }

    await project.save();
    await project.populate("client", "clientName companyName email phone status");
    await project.populate("clients", "clientName companyName email phone status");
    await project.populate("teamMembers.user", "firstName lastName email avatar role");

    await logActivity({
      action: "update_project",
      description: `Project "${project.projectName}" was updated`,
      performedBy: req.user._id,
      entityType: "project",
      entityId: project._id,
      changes: {
        before: beforeState,
        after: project.toObject(),
      },
    });

    res.status(200).json({ success: true, data: project });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete project
// @route   DELETE /api/projects/:id
// @access  Private (creator or admin/manager)
export const deleteProject = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }

    const isCreator = project.createdBy && project.createdBy.toString() === req.user._id.toString();
    if (!isCreator) {
      return res.status(403).json({ success: false, message: "Only the project creator can delete this project" });
    }

    await Project.findByIdAndDelete(req.params.id);

    await logActivity({
      action: "delete_project",
      description: `Project "${project.projectName}" was deleted`,
      performedBy: req.user._id,
      entityType: "project",
      entityId: project._id,
    });

    res.status(200).json({ success: true, message: "Project deleted successfully" });
  } catch (error) {
    next(error);
  }
};

// @desc    Add team member to project
// @route   POST /api/projects/:id/members
// @access  Private
export const addTeamMember = async (req, res, next) => {
  try {
    const user = req.body.user || req.body.userId;
    const { responsibility } = req.body;
    if (!user) {
      return res.status(400).json({ success: false, message: "User ID is required" });
    }
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }
    if (!canAccessProject(project, req.user._id)) {
      return res.status(403).json({ success: false, message: "Not authorized to manage this project" });
    }

    const alreadyMember = project.teamMembers.some(
      (m) => m.user && m.user.toString() === String(user)
    );
    if (alreadyMember) {
      return res.status(400).json({ success: false, message: "User already in team members" });
    }

    project.teamMembers.push({ user, responsibility, assignedAt: new Date() });
    await project.save();
    await project.populate("teamMembers.user", "firstName lastName email avatar role");

    await createNotification({
      recipient: user,
      title: "Added to Project Team",
      message: `You were added to project "${project.projectName}" (${responsibility || "Team Member"}).`,
      type: "task_assigned",
      channels: ["in_app"],
      entityType: "project",
      entityId: project._id,
    });

    res.status(200).json({ success: true, data: project.teamMembers });
  } catch (error) {
    next(error);
  }
};

// @desc    Remove team member from project
// @route   DELETE /api/projects/:id/members/:userId
// @access  Private
export const removeTeamMember = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }
    if (!canAccessProject(project, req.user._id)) {
      return res.status(403).json({ success: false, message: "Not authorized to manage this project" });
    }

    project.teamMembers = project.teamMembers.filter(
      (m) => m.user && m.user.toString() !== req.params.userId
    );
    await project.save();
    await project.populate("teamMembers.user", "firstName lastName email avatar role");

    res.status(200).json({ success: true, data: project.teamMembers });
  } catch (error) {
    next(error);
  }
};

// @desc    Add attachment to project
// @route   POST /api/projects/:id/attachments
// @access  Private
export const addAttachment = async (req, res, next) => {
  try {
    const { name, url } = req.body;
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }

    project.attachments.push({
      name,
      url,
      uploadedBy: req.user._id,
    });
    await project.save();

    res.status(201).json({ success: true, data: project.attachments });
  } catch (error) {
    next(error);
  }
};

// @desc    Update project's custom client stages & custom fields schema
// @route   PUT /api/projects/:id/schema
// @access  Private
export const updateProjectSchema = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }
    if (!canAccessProject(project, req.user._id)) {
      return res.status(403).json({ success: false, message: "Not authorized to update this project schema" });
    }

    if (req.body.clientStages !== undefined) {
      project.clientStages = normalizeClientStages(req.body.clientStages);
    }
    if (req.body.customFields !== undefined) {
      project.customFields = normalizeCustomFields(req.body.customFields);
    }

    await project.save();

    await logActivity({
      action: "update_project_schema",
      description: `Updated custom stages & fields for project "${project.projectName}"`,
      performedBy: req.user._id,
      entityType: "project",
      entityId: project._id,
    });

    res.status(200).json({
      success: true,
      data: {
        _id: project._id,
        clientStages: project.clientStages,
        customFields: project.customFields,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all clients inside a project
// @route   GET /api/projects/:id/clients
// @access  Private
export const getProjectClients = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id).select(
      "projectName projectCode clientStages customFields clients client createdBy projectManager teamMembers"
    );
    if (!project) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }
    if (!canAccessProject(project, req.user._id)) {
      return res.status(403).json({ success: false, message: "Not authorized to view clients of this project" });
    }

    const { stage, search } = req.query;
    const linkedIds = [
      ...(Array.isArray(project.clients) ? project.clients : []),
      ...(project.client ? [project.client] : []),
    ];

    const query = {
      isArchived: false,
      $or: [{ project: project._id }, ...(linkedIds.length > 0 ? [{ _id: { $in: linkedIds } }] : [])],
    };

    if (stage) {
      query.$and = [
        ...(query.$and || []),
        { $or: [{ stage }, { "stageHistory.stage": stage }] },
      ];
    }
    if (search) {
      const safeSearch = new RegExp(escapeRegex(search), "i");
      query.$and = [
        ...(query.$and || []),
        {
          $or: [
            { clientName: safeSearch },
            { companyName: safeSearch },
            { email: safeSearch },
            { phone: safeSearch },
          ],
        },
      ];
    }

    const clients = await Client.find(query)
      .populate("assignedTo", "firstName lastName email avatar")
      .populate("createdBy", "firstName lastName email")
      .populate("stageHistory.movedBy", "firstName lastName email")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: clients.length,
      data: clients,
      schema: {
        clientStages: project.clientStages,
        customFields: project.customFields,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a client directly inside a project
// @route   POST /api/projects/:id/clients
// @access  Private
export const createProjectClient = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }
    if (!canAccessProject(project, req.user._id)) {
      return res.status(403).json({ success: false, message: "Not authorized to add clients to this project" });
    }

    const {
      clientName,
      companyName,
      email,
      phone,
      stage,
      estimatedValue,
      notes,
      customValues,
    } = req.body;

    if (!clientName?.trim()) {
      return res.status(400).json({ success: false, message: "Client name is required" });
    }

    const validStageKeys = new Set((project.clientStages || []).map((s) => s.key));
    const resolvedStage =
      stage && validStageKeys.has(stage)
        ? stage
        : project.clientStages?.[0]?.key || "lead";

    const { valid, errors, values } = validateAndCoerceCustomValues(
      project.customFields || [],
      customValues
    );
    if (!valid) {
      return res.status(400).json({ success: false, message: errors.join("; ") });
    }

    const resolvedStageObj = (project.clientStages || []).find((s) => s.key === resolvedStage);
    const client = await Client.create({
      project: project._id,
      stage: resolvedStage,
      stageHistory: [
        {
          stage: resolvedStage,
          label: resolvedStageObj?.label || resolvedStage,
          fromStage: null,
          enteredAt: new Date(),
          movedBy: req.user._id,
          note: "Initial stage",
        },
      ],
      customValues: values,
      clientName: clientName.trim(),
      companyName: companyName?.trim() || undefined,
      email: email?.trim() || undefined,
      phone: phone?.trim() || undefined,
      estimatedValue: estimatedValue ? Number(estimatedValue) : 0,
      notes: notes?.trim() || undefined,
      createdBy: req.user._id,
    });

    // Link client onto project.clients (and project.client if empty)
    if (!project.client) project.client = client._id;
    const alreadyLinked = (project.clients || []).some((id) => id.toString() === client._id.toString());
    if (!alreadyLinked) {
      project.clients.push(client._id);
    }
    await project.save();

    await client.populate("createdBy", "firstName lastName email");

    await logActivity({
      action: "create_project_client",
      description: `Added client "${client.clientName}" to project "${project.projectName}"`,
      performedBy: req.user._id,
      entityType: "client",
      entityId: client._id,
    });

    if (project.projectManager && project.projectManager.toString() !== req.user._id.toString()) {
      await createNotification({
        recipient: project.projectManager,
        title: "New Client Added to Project",
        message: `${req.user.firstName} added "${client.clientName}" to "${project.projectName}".`,
        type: "new_client",
        channels: ["in_app"],
        entityType: "project",
        entityId: project._id,
      });
    }

    res.status(201).json({ success: true, data: client });
  } catch (error) {
    next(error);
  }
};

// @desc    Move a client to a custom stage inside a project
// @route   PATCH /api/projects/:id/clients/:clientId/stage
// @access  Private
export const updateProjectClientStage = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }
    if (!canAccessProject(project, req.user._id)) {
      return res.status(403).json({ success: false, message: "Not authorized to update clients in this project" });
    }

    const { stage } = req.body;
    const stageObj = (project.clientStages || []).find((s) => s.key === stage);
    if (!stageObj) {
      return res.status(400).json({ success: false, message: "Invalid stage for this project" });
    }

    const client = await Client.findById(req.params.clientId);
    if (!client) {
      return res.status(404).json({ success: false, message: "Client not found" });
    }

    const previousStage = client.stage;
    const stageLabels = new Map((project.clientStages || []).map((s) => [s.key, s.label]));
    if (!Array.isArray(client.stageHistory)) {
      client.stageHistory = [];
    }
    // Preserve previous stage in history if not yet recorded (legacy records)
    if (previousStage && client.stageHistory.length === 0) {
      client.stageHistory.push({
        stage: previousStage,
        label: stageLabels.get(previousStage) || previousStage,
        fromStage: null,
        enteredAt: client.createdAt || new Date(),
        movedBy: client.createdBy || req.user._id,
        note: "Initial stage",
      });
    }
    // Append new stage to hierarchical history without removing previous stages
    if (previousStage !== stageObj.key) {
      client.stageHistory.push({
        stage: stageObj.key,
        label: stageObj.label,
        fromStage: previousStage || null,
        enteredAt: new Date(),
        movedBy: req.user._id,
        note: typeof req.body.note === "string" ? req.body.note.trim() : "",
      });
    }
    client.stage = stageObj.key;
    if (!client.project) client.project = project._id;
    await client.save();
    await client.populate("stageHistory.movedBy", "firstName lastName email");

    await logActivity({
      action: "move_client_stage",
      description: `Moved "${client.clientName}" from "${previousStage}" to "${stageObj.label}" in "${project.projectName}"`,
      performedBy: req.user._id,
      entityType: "client",
      entityId: client._id,
    });

    res.status(200).json({ success: true, data: client });
  } catch (error) {
    next(error);
  }
};

// @desc    Get follow-up & stage logs for a client inside a project
// @route   GET /api/projects/:id/clients/:clientId/followups
// @access  Private
export const getProjectClientFollowUps = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id).select("createdBy projectManager teamMembers");
    if (!project) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }
    if (!canAccessProject(project, req.user._id)) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }

    const logs = await FollowUp.find({
      project: project._id,
      client: req.params.clientId,
    })
      .populate("assignedTo", "firstName lastName email")
      .populate("createdBy", "firstName lastName email")
      .sort({ createdAt: -1 });

    res.status(200).json({ success: true, count: logs.length, data: logs });
  } catch (error) {
    next(error);
  }
};

// @desc    Log a stage follow-up result and optionally schedule next action + reminder
// @route   POST /api/projects/:id/clients/:clientId/followups
// @access  Private
export const logProjectClientFollowUp = async (req, res, next) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }
    if (!canAccessProject(project, req.user._id)) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }

    const client = await Client.findById(req.params.clientId);
    if (!client) {
      return res.status(404).json({ success: false, message: "Client not found" });
    }

    const {
      title,
      type = "call",
      outcome = "connected_interested",
      outcomeNotes = "",
      moveToStage,
      nextActionTitle,
      nextActionStage,
      nextFollowUpAt,
      reminderAt,
    } = req.body;

    const stageLabels = new Map((project.clientStages || []).map((s) => [s.key, s.label]));
    const recordedStage = client.stage || project.clientStages?.[0]?.key || "lead";

    const logged = await FollowUp.create({
      title: title?.trim() || `${stageLabels.get(recordedStage) || recordedStage} Follow-Up`,
      client: client._id,
      project: project._id,
      stage: recordedStage,
      nextStage: moveToStage || nextActionStage || undefined,
      assignedTo: req.user._id,
      createdBy: req.user._id,
      type,
      status: "completed",
      outcome,
      outcomeNotes: outcomeNotes?.trim() || "",
      scheduledAt: new Date(),
      completedAt: new Date(),
      nextFollowUpAt: nextFollowUpAt ? new Date(nextFollowUpAt) : undefined,
      nextActionSuggestion: nextActionTitle?.trim() || undefined,
    });

    if (moveToStage && stageLabels.has(moveToStage) && moveToStage !== recordedStage) {
      if (!Array.isArray(client.stageHistory)) {
        client.stageHistory = [];
      }
      if (recordedStage && client.stageHistory.length === 0) {
        client.stageHistory.push({
          stage: recordedStage,
          label: stageLabels.get(recordedStage) || recordedStage,
          fromStage: null,
          enteredAt: client.createdAt || new Date(),
          movedBy: client.createdBy || req.user._id,
          note: "Initial stage",
        });
      }
      client.stageHistory.push({
        stage: moveToStage,
        label: stageLabels.get(moveToStage) || moveToStage,
        fromStage: recordedStage || null,
        enteredAt: new Date(),
        movedBy: req.user._id,
        note: outcomeNotes?.trim() || "",
      });
      client.stage = moveToStage;
    }
    client.lastContactedAt = new Date();

    let scheduledNext = null;
    if (nextFollowUpAt) {
      const nextDate = new Date(nextFollowUpAt);
      const resolvedReminder = reminderAt ? new Date(reminderAt) : nextDate;
      const targetStage = nextActionStage && stageLabels.has(nextActionStage)
        ? nextActionStage
        : client.stage;

      scheduledNext = await FollowUp.create({
        title: nextActionTitle?.trim() || `Next: ${stageLabels.get(targetStage) || targetStage}`,
        client: client._id,
        project: project._id,
        stage: targetStage,
        assignedTo: req.user._id,
        createdBy: req.user._id,
        type,
        status: "pending",
        outcome: "pending",
        scheduledAt: nextDate,
        reminderAt: resolvedReminder,
        previousFollowUp: logged._id,
      });

      logged.nextFollowUp = scheduledNext._id;
      await logged.save();

      client.nextFollowUpAt = nextDate;

      await createNotification({
        recipient: req.user._id,
        title: `Reminder Scheduled · ${client.clientName}`,
        message: `${scheduledNext.title} scheduled for ${nextDate.toLocaleString()} (${project.projectName}).`,
        type: "follow_up",
        channels: ["in_app"],
        entityType: "followup",
        entityId: scheduledNext._id,
      });
    }

    await client.save();

    await logActivity({
      action: "log_client_followup",
      description: `Logged ${type} (${outcome}) for "${client.clientName}" in "${project.projectName}"`,
      performedBy: req.user._id,
      entityType: "client",
      entityId: client._id,
    });

    res.status(201).json({
      success: true,
      data: {
        logged,
        scheduledNext,
        client,
      },
    });
  } catch (error) {
    next(error);
  }
};
