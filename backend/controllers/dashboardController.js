import Client from "../models/Client.js";
import Deal from "../models/Deal.js";
import Project from "../models/Project.js";
import FollowUp from "../models/FollowUp.js";
import Activity from "../models/Activity.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";
import Invitation from "../models/Invitation.js";
import { computePipelineForecast } from "./dealController.js";
import { buildAccessibleProjectFilter } from "../utils/projectAccess.js";

// @desc    Get dashboard metrics & summaries (scoped to current user's projects & data)
// @route   GET /api/dashboard
// @access  Private
export const getDashboardStats = async (req, res, next) => {
  try {
    const projectFilter = buildAccessibleProjectFilter(req.user._id);
    const accessibleProjectIds = await Project.find(projectFilter).distinct("_id");

    const clientFilter = {
      isArchived: false,
      $or: [
        { createdBy: req.user._id },
        ...(accessibleProjectIds.length > 0 ? [{ project: { $in: accessibleProjectIds } }] : []),
      ],
    };

    const [
      totalClients,
      clientsByStatus,
      allDeals,
      totalProjects,
      projectsByStatus,
      pendingFollowUps,
      todayFollowUps,
      recentActivities,
      totalUsers,
      unreadNotifications,
      pendingInvitations,
      recentProjects,
    ] = await Promise.all([
      Client.countDocuments(clientFilter),
      Client.aggregate([
        { $match: clientFilter },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Deal.find({ createdBy: req.user._id }).select("stage amount probability"),
      Project.countDocuments(projectFilter),
      Project.aggregate([
        { $match: projectFilter },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      FollowUp.countDocuments({
        assignedTo: req.user._id,
        status: { $in: ["pending", "in_progress"] },
      }),
      FollowUp.countDocuments({
        assignedTo: req.user._id,
        status: { $in: ["pending", "in_progress"] },
        scheduledAt: {
          $gte: new Date(new Date().setHours(0, 0, 0, 0)),
          $lte: new Date(new Date().setHours(23, 59, 59, 999)),
        },
      }),
      Activity.find({ performedBy: req.user._id })
        .populate("performedBy", "firstName lastName email avatar")
        .sort({ createdAt: -1 })
        .limit(10),
      User.countDocuments({ status: "active" }),
      Notification.countDocuments({ recipient: req.user._id, isRead: false }),
      Invitation.countDocuments({
        invitedBy: req.user._id,
        status: "pending",
        expiresAt: { $gt: new Date() },
      }),
      Project.find(projectFilter)
        .select("projectName projectCode status priority clients clientStages customFields createdAt")
        .sort({ updatedAt: -1 })
        .limit(6),
    ]);

    // Format aggregate results into maps
    const clientsStatusMap = {};
    clientsByStatus.forEach((item) => {
      clientsStatusMap[item._id] = item.count;
    });

    const projectsStatusMap = {};
    projectsByStatus.forEach((item) => {
      projectsStatusMap[item._id] = item.count;
    });

    const dealsForecast = computePipelineForecast(allDeals);

    res.status(200).json({
      success: true,
      data: {
        summary: {
          totalClients,
          totalProjects,
          totalUsers,
          unreadNotifications,
          pendingInvitations,
          pendingFollowUps,
          todayFollowUps,
          openDeals: dealsForecast.openCount,
          openPipelineValue: dealsForecast.openPipelineValue,
          weightedForecast: dealsForecast.weightedForecast,
          wonRevenue: dealsForecast.wonRevenue,
          winRate: dealsForecast.winRate,
        },
        clientsByStatus: clientsStatusMap,
        projectsByStatus: projectsStatusMap,
        dealsForecast,
        recentProjects,
        recentActivities,
      },
    });
  } catch (error) {
    next(error);
  }
};
