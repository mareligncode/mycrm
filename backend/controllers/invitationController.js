import Invitation from "../models/Invitation.js";
import Project from "../models/Project.js";
import User from "../models/User.js";
import { generateRandomToken, hashToken, generateToken } from "../utils/token.js";
import { logActivity } from "../utils/activityLogger.js";
import { createNotification } from "../utils/notificationService.js";
import { sendTelegramMessage, shouldDispatchTelegramEvent } from "../utils/telegramService.js";
import { sendEmail, isEmailConfigured } from "../utils/emailService.js";
import { isValidEmail, isValidObjectId } from "../middleware/validate.js";
import { canAccessProject } from "../utils/projectAccess.js";

const buildInviteUrls = (rawToken, email) => {
  const query = email
    ? `token=${rawToken}&email=${encodeURIComponent(email)}`
    : `token=${rawToken}`;
  const invitationUrl = `/?${query}`;
  const appBaseUrl = (process.env.FRONTEND_URL || "").replace(/\/+$/, "");
  const fullInviteLink = appBaseUrl ? `${appBaseUrl}${invitationUrl}` : invitationUrl;
  return { invitationUrl, fullInviteLink };
};

// @desc    Create and send an invitation (by email or shareable link, optionally per project)
// @route   POST /api/invitations
// @access  Private
export const createInvitation = async (req, res, next) => {
  try {
    const {
      email,
      role = "member",
      project,
      inviteMethod = "email",
      maxUses = null,
    } = req.body;

    const method = inviteMethod === "link" ? "link" : "email";
    const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";

    if (method === "email" && (!normalizedEmail || !isValidEmail(normalizedEmail))) {
      return res.status(400).json({ success: false, message: "A valid email is required" });
    }

    let targetProject = null;
    if (project) {
      if (!isValidObjectId(project)) {
        return res.status(400).json({ success: false, message: "Invalid project ID" });
      }
      targetProject = await Project.findById(project);
      if (!targetProject) {
        return res.status(404).json({ success: false, message: "Project not found" });
      }
      if (!canAccessProject(targetProject, req.user._id)) {
        return res.status(403).json({ success: false, message: "Not authorized to invite to this project" });
      }
    }

    if (method === "email") {
      const existingUser = await User.findOne({ email: normalizedEmail });
      if (existingUser) {
        return res.status(400).json({
          success: false,
          message: "A user with this email already exists",
        });
      }

      // Check if there is an active pending invitation for this email in the same project scope
      const dupQuery = {
        email: normalizedEmail,
        status: "pending",
        expiresAt: { $gt: new Date() },
        project: targetProject ? targetProject._id : { $in: [null, undefined] },
      };
      const activeInvitation = await Invitation.findOne(dupQuery);

      if (activeInvitation) {
        return res.status(400).json({
          success: false,
          message: targetProject
            ? "An active invitation for this email already exists in this project"
            : "An active invitation for this email already exists",
        });
      }
    }

    const rawToken = generateRandomToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    const resolvedMaxUses =
      method === "link" && maxUses !== null && maxUses !== "" && Number(maxUses) > 0
        ? Number(maxUses)
        : null;

    const invitation = await Invitation.create({
      email: method === "email" ? normalizedEmail : undefined,
      inviteMethod: method,
      role,
      project: targetProject ? targetProject._id : undefined,
      tokenHash,
      invitedBy: req.user._id,
      status: "pending",
      maxUses: resolvedMaxUses,
      expiresAt,
    });

    const scopeLabel = targetProject
      ? `project "${targetProject.projectName}" (${targetProject.projectCode})`
      : "workspace";

    await logActivity({
      action: "create_invitation",
      description:
        method === "link"
          ? `Shareable invite link created for ${scopeLabel} with role ${role} by ${req.user.email}`
          : `Invitation sent to ${normalizedEmail} for ${scopeLabel} with role ${role} by ${req.user.email}`,
      performedBy: req.user._id,
      entityType: "invitation",
      entityId: invitation._id,
    });

    // Telegram notification if configured
    if (await shouldDispatchTelegramEvent("newInvitation")) {
      await sendTelegramMessage(
        method === "link"
          ? `🔗 *New Invite Link Created*\n\n*Scope:* ${scopeLabel}\n*Role:* ${role}\n*Created By:* ${req.user.firstName} ${req.user.lastName}`
          : `✉️ *New Invitation Sent*\n\n*To:* ${normalizedEmail}\n*Scope:* ${scopeLabel}\n*Role:* ${role}\n*Invited By:* ${req.user.firstName} ${req.user.lastName}`
      );
    }

    const { invitationUrl, fullInviteLink } = buildInviteUrls(
      rawToken,
      method === "email" ? normalizedEmail : ""
    );

    let emailResult = { success: false, reason: method === "link" ? "Link-only invitation" : "Email transport not configured" };
    if (method === "email" && isEmailConfigured()) {
      const subject = targetProject
        ? `You are invited to join "${targetProject.projectName}"`
        : "You are invited to join the CRM Workspace";
      const text = targetProject
        ? `Hello,\n\n${req.user.firstName} ${req.user.lastName} invited you to join project "${targetProject.projectName}" (${targetProject.projectCode}) as "${role}".\n\nOpen this link to accept and set up your account: ${fullInviteLink}\n\nThis invitation expires on ${expiresAt.toUTCString()}.`
        : `Hello,\n\n${req.user.firstName} ${req.user.lastName} invited you to join the CRM as "${role}".\n\nComplete your setup here: ${fullInviteLink}\n\nThis invitation expires on ${expiresAt.toUTCString()}.`;

      emailResult = await sendEmail({
        to: normalizedEmail,
        subject,
        text,
      });
    }

    res.status(201).json({
      success: true,
      message:
        method === "link"
          ? "Shareable invitation link generated"
          : emailResult.success
            ? "Invitation created and emailed successfully"
            : "Invitation link generated successfully",
      data: {
        _id: invitation._id,
        email: invitation.email || null,
        inviteMethod: invitation.inviteMethod,
        role: invitation.role,
        project: targetProject
          ? {
              _id: targetProject._id,
              projectName: targetProject.projectName,
              projectCode: targetProject.projectCode,
            }
          : null,
        maxUses: invitation.maxUses,
        usesCount: invitation.usesCount,
        expiresAt: invitation.expiresAt,
        invitationToken: rawToken,
        invitationUrl,
        invitationLink: fullInviteLink,
        emailSent: emailResult.success,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all invitations (optionally filtered by project or status)
// @route   GET /api/invitations
// @access  Private
export const getInvitations = async (req, res, next) => {
  try {
    const { status, project, page = 1, limit = 20 } = req.query;
    const query = {};

    if (project) {
      if (!isValidObjectId(project)) {
        return res.status(400).json({ success: false, message: "Invalid project ID" });
      }
      const targetProject = await Project.findById(project).select("createdBy projectManager teamMembers");
      if (!targetProject) {
        return res.status(404).json({ success: false, message: "Project not found" });
      }
      if (!canAccessProject(targetProject, req.user._id)) {
        return res.status(403).json({ success: false, message: "Not authorized to view invitations for this project" });
      }
      query.project = targetProject._id;
    } else {
      query.invitedBy = req.user._id;
    }

    if (status) query.status = status;

    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);
    const skip = (pageNum - 1) * limitNum;

    const total = await Invitation.countDocuments(query);
    const invitations = await Invitation.find(query)
      .populate("invitedBy", "firstName lastName email")
      .populate("project", "projectName projectCode")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum);

    res.status(200).json({
      success: true,
      count: invitations.length,
      total,
      totalPages: Math.ceil(total / limitNum),
      currentPage: pageNum,
      data: invitations,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Revoke an invitation
// @route   PUT /api/invitations/:id/revoke
// @access  Private
export const revokeInvitation = async (req, res, next) => {
  try {
    const invitation = await Invitation.findById(req.params.id);
    if (!invitation) {
      return res.status(404).json({ success: false, message: "Invitation not found" });
    }

    const isOwner = invitation.invitedBy && invitation.invitedBy.toString() === req.user._id.toString();
    let hasProjectAccess = false;
    if (!isOwner && invitation.project) {
      const targetProject = await Project.findById(invitation.project).select("createdBy projectManager teamMembers");
      hasProjectAccess = canAccessProject(targetProject, req.user._id);
    }
    if (!isOwner && !hasProjectAccess) {
      return res.status(403).json({ success: false, message: "Not authorized to revoke this invitation" });
    }

    if (invitation.status !== "pending") {
      return res.status(400).json({
        success: false,
        message: `Cannot revoke invitation with status: ${invitation.status}`,
      });
    }

    invitation.status = "revoked";
    await invitation.save();

    await logActivity({
      action: "revoke_invitation",
      description: `Invitation${invitation.email ? ` to ${invitation.email}` : " link"} was revoked`,
      performedBy: req.user._id,
      entityType: "invitation",
      entityId: invitation._id,
    });

    res.status(200).json({ success: true, message: "Invitation revoked", data: invitation });
  } catch (error) {
    next(error);
  }
};

// @desc    Verify invitation token (Public)
// @route   GET /api/invitations/verify/:token
// @access  Public
export const verifyInvitation = async (req, res, next) => {
  try {
    let rawToken = req.params.token || req.query.token;
    if (!rawToken) {
      return res.status(400).json({ success: false, message: "Token is required" });
    }
    // Handle cases where full URL was passed
    if (rawToken.includes("token=")) {
      rawToken = rawToken.split("token=")[1].split("&")[0];
    }
    const tokenHash = hashToken(rawToken);
    const invitation = await Invitation.findOne({
      tokenHash,
      status: "pending",
      expiresAt: { $gt: new Date() },
    })
      .populate("invitedBy", "firstName lastName")
      .populate("project", "projectName projectCode");

    if (!invitation) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired invitation token",
      });
    }

    if (invitation.maxUses && invitation.usesCount >= invitation.maxUses) {
      return res.status(400).json({
        success: false,
        message: "This invitation link has reached its maximum uses",
      });
    }

    res.status(200).json({
      success: true,
      data: {
        email: invitation.email || "",
        inviteMethod: invitation.inviteMethod || (invitation.email ? "email" : "link"),
        role: invitation.role,
        project: invitation.project || null,
        invitedBy: invitation.invitedBy,
        expiresAt: invitation.expiresAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Accept invitation and complete user registration (Public)
// @route   POST /api/invitations/accept
// @access  Public
export const acceptInvitation = async (req, res, next) => {
  try {
    let { token, firstName, lastName, password, phone, email } = req.body;

    if (!token || !firstName || !lastName || !password) {
      return res.status(400).json({
        success: false,
        message: "Token, first name, last name, and password are required",
      });
    }

    if (token.includes("token=")) {
      token = token.split("token=")[1].split("&")[0];
    }

    const tokenHash = hashToken(token);
    const invitation = await Invitation.findOne({
      tokenHash,
      status: "pending",
      expiresAt: { $gt: new Date() },
    });

    if (!invitation) {
      return res.status(400).json({
        success: false,
        message: "Invalid, expired, or already used invitation token",
      });
    }

    if (invitation.maxUses && invitation.usesCount >= invitation.maxUses) {
      return res.status(400).json({
        success: false,
        message: "This invitation link has reached its maximum uses",
      });
    }

    const isLinkInvite = invitation.inviteMethod === "link" || !invitation.email;
    const resolvedEmail = isLinkInvite
      ? String(email || "").trim().toLowerCase()
      : invitation.email;

    if (!resolvedEmail || !isValidEmail(resolvedEmail)) {
      return res.status(400).json({
        success: false,
        message: "A valid email address is required",
      });
    }

    const existingUser = await User.findOne({ email: resolvedEmail });
    if (existingUser) {
      return res.status(400).json({ success: false, message: "User already exists with this email" });
    }

    const user = await User.create({
      firstName,
      lastName,
      email: resolvedEmail,
      password,
      phone,
      role: invitation.role,
      invitedBy: invitation.invitedBy,
      status: "active",
      lastLogin: new Date(),
    });

    invitation.usesCount = (invitation.usesCount || 0) + 1;
    invitation.acceptedBy = Array.isArray(invitation.acceptedBy)
      ? [...invitation.acceptedBy, user._id]
      : [user._id];
    invitation.acceptedAt = new Date();

    if (!isLinkInvite || (invitation.maxUses && invitation.usesCount >= invitation.maxUses)) {
      invitation.status = "accepted";
    }
    await invitation.save();

    if (invitation.project) {
      const targetProject = await Project.findById(invitation.project);
      if (targetProject) {
        const alreadyMember = (targetProject.teamMembers || []).some(
          (m) => m.user && m.user.toString() === user._id.toString()
        );
        if (!alreadyMember) {
          targetProject.teamMembers.push({
            user: user._id,
            responsibility: invitation.role || "member",
            assignedAt: new Date(),
          });
          await targetProject.save();
        }
      }
    }

    await logActivity({
      action: "accept_invitation",
      description: `${user.firstName} ${user.lastName} accepted invitation and joined as ${user.role}`,
      performedBy: user._id,
      entityType: "user",
      entityId: user._id,
    });

    await createNotification({
      recipient: invitation.invitedBy,
      title: "Invitation Accepted",
      message: `${user.firstName} ${user.lastName} has accepted your invitation.`,
      type: "invitation",
      channels: ["in_app"],
      entityType: "user",
      entityId: user._id,
    });

    const jwtToken = generateToken(user._id);

    res.status(201).json({
      success: true,
      message: "Account created successfully",
      data: {
        _id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
        token: jwtToken,
      },
    });
  } catch (error) {
    next(error);
  }
};
