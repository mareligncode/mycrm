import User from "../models/User.js";
import { generateToken } from "../utils/token.js";
import { logActivity } from "../utils/activityLogger.js";
import { createNotification } from "../utils/notificationService.js";
import { isValidEmail } from "../middleware/validate.js";

const getSuperAdminEmails = () =>
  `${process.env.SUPER_ADMIN_EMAIL || ""},${process.env.SUPER_ADMIN_EMAILS || ""}`
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

const applySuperAdminAllowlist = async (user) => {
  if (!user?.email) return user;
  const allowlist = getSuperAdminEmails();
  if (allowlist.includes(user.email.toLowerCase()) && user.role !== "super_admin") {
    user.role = "super_admin";
    user.permissions = ["all"];
    await user.save({ validateBeforeSave: false });
  }
  return user;
};

const formatAuthUser = (user, token) => ({
  _id: user._id,
  firstName: user.firstName,
  lastName: user.lastName,
  email: user.email,
  phone: user.phone,
  bio: user.bio,
  role: user.role,
  department: user.department,
  permissions: user.permissions,
  avatar: user.avatar,
  authProvider: user.authProvider,
  telegram: user.telegram,
  token,
});

// @desc    Public user signup via form
// @route   POST /api/auth/register
// @access  Public
export const register = async (req, res, next) => {
  try {
    const { firstName, lastName, email, password, phone, department } = req.body;

    if (!firstName?.trim() || !lastName?.trim() || !email?.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: "First name, last name, email, and password are required",
      });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: "Please provide a valid email address" });
    }

    if (String(password).length < 6) {
      return res.status(400).json({ success: false, message: "Password must be at least 6 characters" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const userExists = await User.findOne({ email: normalizedEmail });
    if (userExists) {
      return res.status(400).json({ success: false, message: "An account with this email already exists" });
    }

    const isFirstUser = (await User.countDocuments()) === 0;
    const user = await User.create({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: normalizedEmail,
      password,
      phone: phone?.trim() || undefined,
      department: department?.trim() || undefined,
      authProvider: "local",
      role: isFirstUser ? "super_admin" : "member",
      status: "active",
      permissions: isFirstUser ? ["all"] : ["projects", "clients", "invitations"],
      lastLogin: new Date(),
    });

    await createNotification({
      recipient: user._id,
      type: "system",
      title: "Welcome to CRM Workspace",
      message: "Your account is ready. Create a project, customize client stages & fields, and invite your team.",
      link: "/projects",
    });

    await logActivity({
      action: "register_user",
      description: `User ${user.email} signed up via form.`,
      performedBy: user._id,
      entityType: "user",
      entityId: user._id,
    });

    const token = generateToken(user._id);
    res.status(201).json({ success: true, data: formatAuthUser(user, token) });
  } catch (error) {
    next(error);
  }
};

// @desc    Sign up or sign in with Google
// @route   POST /api/auth/google
// @access  Public
export const googleAuth = async (req, res, next) => {
  try {
    const idToken = req.body.credential || req.body.idToken;
    const accessToken = req.body.accessToken;

    if (!idToken && !accessToken) {
      return res.status(400).json({
        success: false,
        message: "Google credential or accessToken is required",
      });
    }

    let profile = null;

    if (idToken) {
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
      );
      if (!verifyRes.ok) {
        return res.status(401).json({ success: false, message: "Invalid Google ID token" });
      }
      const payload = await verifyRes.json();
      if (process.env.GOOGLE_CLIENT_ID && payload.aud !== process.env.GOOGLE_CLIENT_ID) {
        return res.status(401).json({ success: false, message: "Google token audience mismatch" });
      }
      if (payload.email_verified === "false" || payload.email_verified === false) {
        return res.status(401).json({ success: false, message: "Google email is not verified" });
      }
      profile = {
        googleId: payload.sub,
        email: payload.email,
        firstName: payload.given_name || (payload.name ? payload.name.split(" ")[0] : "User"),
        lastName: payload.family_name || (payload.name ? payload.name.split(" ").slice(1).join(" ") : "") || "Google",
        avatar: payload.picture,
      };
    } else {
      const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!userInfoRes.ok) {
        return res.status(401).json({ success: false, message: "Invalid Google access token" });
      }
      const payload = await userInfoRes.json();
      profile = {
        googleId: payload.sub,
        email: payload.email,
        firstName: payload.given_name || (payload.name ? payload.name.split(" ")[0] : "User"),
        lastName: payload.family_name || (payload.name ? payload.name.split(" ").slice(1).join(" ") : "") || "Google",
        avatar: payload.picture,
      };
    }

    if (!profile?.email) {
      return res.status(400).json({ success: false, message: "Google account email not available" });
    }

    const normalizedEmail = profile.email.toLowerCase().trim();
    let user = await User.findOne({
      $or: [{ googleId: profile.googleId }, { email: normalizedEmail }],
    }).select("+password");

    if (user) {
      if (user.status !== "active") {
        return res.status(403).json({
          success: false,
          message: `Your account is ${user.status}. Please contact an administrator.`,
        });
      }
      if (!user.googleId) user.googleId = profile.googleId;
      if (!user.avatar && profile.avatar) user.avatar = profile.avatar;
      user.authProvider = user.password ? "both" : "google";
      user.lastLogin = new Date();
      await user.save({ validateBeforeSave: false });
    } else {
      const isFirstUser = (await User.countDocuments()) === 0;
      user = await User.create({
        firstName: profile.firstName,
        lastName: profile.lastName,
        email: normalizedEmail,
        googleId: profile.googleId,
        avatar: profile.avatar,
        authProvider: "google",
        role: isFirstUser ? "super_admin" : "member",
        status: "active",
        permissions: isFirstUser ? ["all"] : ["projects", "clients", "invitations"],
        lastLogin: new Date(),
      });

      await createNotification({
        recipient: user._id,
        type: "system",
        title: "Welcome to CRM Workspace",
        message: "Signed up with Google. Start by creating a project and customizing your client pipeline.",
        link: "/projects",
      });

      await logActivity({
        action: "register_google",
        description: `User ${user.email} signed up with Google.`,
        performedBy: user._id,
        entityType: "user",
        entityId: user._id,
      });
    }

    await applySuperAdminAllowlist(user);

    const token = generateToken(user._id);
    res.status(200).json({ success: true, data: formatAuthUser(user, token) });
  } catch (error) {
    next(error);
  }
};

// @desc    Register initial super admin (or allow super_admin to register new users directly)
// @route   POST /api/auth/register-admin
// @access  Public (if no super admin exists) / Private (super_admin only)
export const registerAdmin = async (req, res, next) => {
  try {
    const { firstName, lastName, email, password, phone, role } = req.body;

    const existingUserCount = await User.countDocuments();
    if (existingUserCount > 0) {
      return res.status(403).json({
        success: false,
        message: "Initial setup has already been completed. Use invitations or admin controls.",
      });
    }

    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ success: false, message: "Email already in use" });
    }

    const user = await User.create({
      firstName,
      lastName,
      email,
      password,
      phone,
      role: role || "super_admin",
      status: "active",
      permissions: ["all"],
    });

    await logActivity({
      action: "register_super_admin",
      description: `Initial Super Admin ${user.email} registered.`,
      performedBy: user._id,
      entityType: "user",
      entityId: user._id,
    });

    const token = generateToken(user._id);

    res.status(201).json({
      success: true,
      data: {
        _id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
        permissions: user.permissions,
        token,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Authenticate user & get token
// @route   POST /api/auth/login
// @access  Public
export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: "Please provide email and password" });
    }

    const user = await User.findOne({ email }).select("+password");

    if (!user) {
      return res.status(401).json({ success: false, message: "Invalid credentials" });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Invalid credentials" });
    }

    if (user.status !== "active") {
      return res.status(403).json({
        success: false,
        message: `Your account is ${user.status}. Please contact an administrator.`,
      });
    }

    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });
    await applySuperAdminAllowlist(user);

    const token = generateToken(user._id);

    res.status(200).json({
      success: true,
      data: formatAuthUser(user, token),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Super Admin login for /marelign/admin/manage
// @route   POST /api/auth/super-admin-login
// @access  Public
export const superAdminLogin = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email?.trim() || !password) {
      return res.status(400).json({ success: false, message: "Please provide email and password" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select("+password");

    if (!user) {
      return res.status(401).json({ success: false, message: "Invalid credentials" });
    }

    if (!user.password) {
      return res.status(400).json({
        success: false,
        message: "This account uses Google Sign-In. Please click Continue with Google below.",
      });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Invalid credentials" });
    }

    if (user.status !== "active") {
      return res.status(403).json({
        success: false,
        message: `Your account is ${user.status}. Please contact an administrator.`,
      });
    }

    await applySuperAdminAllowlist(user);

    if (user.role !== "super_admin") {
      return res.status(403).json({
        success: false,
        message: "Access denied. This email does not have Super Admin privileges.",
      });
    }

    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    const token = generateToken(user._id);
    res.status(200).json({ success: true, data: formatAuthUser(user, token) });
  } catch (error) {
    next(error);
  }
};

// @desc    Get current user profile
// @route   GET /api/auth/me
// @access  Private
export const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).populate("invitedBy", "firstName lastName email");
    await applySuperAdminAllowlist(user);
    res.status(200).json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};

// @desc    Update current user profile
// @route   PUT /api/auth/profile
// @access  Private
export const updateProfile = async (req, res, next) => {
  try {
    const { firstName, lastName, phone, avatar, bio, department, telegram } = req.body;
    const user = await User.findById(req.user._id);

    if (firstName) user.firstName = firstName;
    if (lastName) user.lastName = lastName;
    if (phone !== undefined) user.phone = phone;
    if (avatar !== undefined) user.avatar = avatar;
    if (bio !== undefined) user.bio = bio;
    if (department !== undefined) user.department = department;
    if (telegram) {
      user.telegram = {
        ...user.telegram,
        ...telegram,
      };
    }

    await user.save();

    res.status(200).json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};

// @desc    Change password
// @route   PUT /api/auth/change-password
// @access  Private
export const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ success: false, message: "New password must be at least 6 characters" });
    }

    const user = await User.findById(req.user._id).select("+password");

    if (user.password) {
      if (!currentPassword) {
        return res.status(400).json({ success: false, message: "Please provide current password" });
      }
      const isMatch = await user.matchPassword(currentPassword);
      if (!isMatch) {
        return res.status(400).json({ success: false, message: "Incorrect current password" });
      }
    }

    user.password = newPassword;
    if (user.authProvider === "google") {
      user.authProvider = "both";
    }
    await user.save();

    await logActivity({
      action: "change_password",
      description: "User changed their password",
      performedBy: user._id,
      entityType: "user",
      entityId: user._id,
    });

    res.status(200).json({ success: true, message: "Password updated successfully" });
  } catch (error) {
    next(error);
  }
};
