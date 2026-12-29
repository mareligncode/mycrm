import User from "../models/User.js";
import Project from "../models/Project.js";
import Client from "../models/Client.js";
import Invitation from "../models/Invitation.js";
import { logActivity } from "../utils/activityLogger.js";
import { isValidEmail } from "../middleware/validate.js";

// @desc    Platform-wide overview for super_admin
// @route   GET /api/admin/overview
// @access  Private (super_admin)
export const getAdminOverview = async (req, res, next) => {
  try {
    const [
      totalUsers,
      activeUsers,
      suspendedUsers,
      totalProjects,
      totalClients,
      pendingInvitations,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ status: "active" }),
      User.countDocuments({ status: "suspended" }),
      Project.countDocuments(),
      Client.countDocuments({ isArchived: false }),
      Invitation.countDocuments({ status: "pending", expiresAt: { $gt: new Date() } }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        totalUsers,
        activeUsers,
        suspendedUsers,
        totalProjects,
        totalClients,
        pendingInvitations,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all users across platform
// @route   GET /api/admin/users
// @access  Private (super_admin)
export const getAdminUsers = async (req, res, next) => {
  try {
    const users = await User.find().sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: users.length, data: users });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a new user or super_admin
// @route   POST /api/admin/users
// @access  Private (super_admin)
export const createAdminUser = async (req, res, next) => {
  try {
    const {
      firstName,
      lastName,
      email,
      password,
      phone,
      department,
      role = "member",
      status = "active",
    } = req.body;

    if (!firstName?.trim() || !lastName?.trim() || !email?.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: "First name, last name, email, and password are required",
      });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: "Valid email is required" });
    }

    if (String(password).length < 6) {
      return res.status(400).json({ success: false, message: "Password must be at least 6 characters" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(400).json({ success: false, message: "A user with this email already exists" });
    }

    const user = await User.create({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: normalizedEmail,
      password,
      phone: phone?.trim() || undefined,
      department: department?.trim() || undefined,
      role,
      status,
      authProvider: "local",
      permissions: role === "super_admin" ? ["all"] : ["projects", "clients", "invitations"],
    });

    await logActivity({
      action: "admin_create_user",
      description: `Super Admin created user ${user.email} with role ${user.role}`,
      performedBy: req.user._id,
      entityType: "user",
      entityId: user._id,
    });

    const safeUser = user.toObject();
    delete safeUser.password;

    res.status(201).json({ success: true, data: safeUser });
  } catch (error) {
    next(error);
  }
};

// @desc    Update any user or super_admin
// @route   PUT /api/admin/users/:id
// @access  Private (super_admin)
export const updateAdminUser = async (req, res, next) => {
  try {
    const { firstName, lastName, email, phone, role, status, department, password } = req.body;
    const user = await User.findById(req.params.id).select("+password");
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const isSelf = user._id.toString() === req.user._id.toString();
    if (isSelf && status && status !== "active") {
      return res.status(400).json({ success: false, message: "You cannot suspend or deactivate yourself" });
    }
    if (isSelf && role && role !== "super_admin") {
      return res.status(400).json({ success: false, message: "You cannot demote your own super_admin role" });
    }

    if (firstName?.trim()) user.firstName = firstName.trim();
    if (lastName?.trim()) user.lastName = lastName.trim();
    if (email?.trim() && email.trim().toLowerCase() !== user.email) {
      if (!isValidEmail(email)) {
        return res.status(400).json({ success: false, message: "Valid email is required" });
      }
      const dup = await User.findOne({ email: email.trim().toLowerCase(), _id: { $ne: user._id } });
      if (dup) {
        return res.status(400).json({ success: false, message: "Email already in use" });
      }
      user.email = email.trim().toLowerCase();
    }
    if (phone !== undefined) user.phone = phone;
    if (department !== undefined) user.department = department;
    if (role) {
      user.role = role;
      if (role === "super_admin") user.permissions = ["all"];
    }
    if (status) user.status = status;
    if (password) {
      if (String(password).length < 6) {
        return res.status(400).json({ success: false, message: "Password must be at least 6 characters" });
      }
      user.password = password;
      if (user.authProvider === "google") user.authProvider = "both";
    }

    await user.save();

    await logActivity({
      action: "admin_update_user",
      description: `Super Admin updated user ${user.email} (role: ${user.role}, status: ${user.status})`,
      performedBy: req.user._id,
      entityType: "user",
      entityId: user._id,
    });

    const safeUser = user.toObject();
    delete safeUser.password;

    res.status(200).json({ success: true, data: safeUser });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete any user
// @route   DELETE /api/admin/users/:id
// @access  Private (super_admin)
export const deleteAdminUser = async (req, res, next) => {
  try {
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: "You cannot delete your own account" });
    }
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    await logActivity({
      action: "admin_delete_user",
      description: `Super Admin deleted user ${user.email}`,
      performedBy: req.user._id,
      entityType: "user",
      entityId: user._id,
    });

    res.status(200).json({ success: true, message: "User deleted" });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all projects across all users
// @route   GET /api/admin/projects
// @access  Private (super_admin)
export const getAdminProjects = async (req, res, next) => {
  try {
    const projects = await Project.find()
      .populate("createdBy", "firstName lastName email")
      .populate("projectManager", "firstName lastName email")
      .sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: projects.length, data: projects });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete any project
// @route   DELETE /api/admin/projects/:id
// @access  Private (super_admin)
export const deleteAdminProject = async (req, res, next) => {
  try {
    const project = await Project.findByIdAndDelete(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, message: "Project not found" });
    }
    res.status(200).json({ success: true, message: "Project deleted" });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all clients across all projects
// @route   GET /api/admin/clients
// @access  Private (super_admin)
export const getAdminClients = async (req, res, next) => {
  try {
    const clients = await Client.find({ isArchived: false })
      .populate("project", "projectName projectCode")
      .populate("createdBy", "firstName lastName email")
      .sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: clients.length, data: clients });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete any client
// @route   DELETE /api/admin/clients/:id
// @access  Private (super_admin)
export const deleteAdminClient = async (req, res, next) => {
  try {
    const client = await Client.findByIdAndDelete(req.params.id);
    if (!client) {
      return res.status(404).json({ success: false, message: "Client not found" });
    }
    res.status(200).json({ success: true, message: "Client deleted" });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all invitations across platform
// @route   GET /api/admin/invitations
// @access  Private (super_admin)
export const getAdminInvitations = async (req, res, next) => {
  try {
    const invitations = await Invitation.find()
      .populate("invitedBy", "firstName lastName email")
      .populate("project", "projectName projectCode")
      .sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: invitations.length, data: invitations });
  } catch (error) {
    next(error);
  }
};

// @desc    Revoke any pending invitation
// @route   PUT /api/admin/invitations/:id/revoke
// @access  Private (super_admin)
export const revokeAdminInvitation = async (req, res, next) => {
  try {
    const invitation = await Invitation.findById(req.params.id);
    if (!invitation) {
      return res.status(404).json({ success: false, message: "Invitation not found" });
    }
    if (invitation.status !== "pending") {
      return res.status(400).json({ success: false, message: `Cannot revoke ${invitation.status} invitation` });
    }
    invitation.status = "revoked";
    await invitation.save();
    res.status(200).json({ success: true, data: invitation });
  } catch (error) {
    next(error);
  }
};
