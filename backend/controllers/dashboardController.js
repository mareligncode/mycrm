import Client from "../models/Client.js";
import Deal from "../models/Deal.js";
import Project from "../models/Project.js";
import FollowUp from "../models/FollowUp.js";
import Activity from "../models/Activity.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";
import Invitation from "../models/Invitation.js";
import { computePipelineForecast } from "./dealController.js";

// @desc    Get dashboard metrics & summaries
// @route   GET /api/dashboard
// @access  Private
export const getDashboardStats = async (req, res, next) => {
  try {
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
      Client.countDocuments({ isArchived: false }),
      Client.aggregate([
        { $match: { isArchived: false } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Deal.find().select("stage amount probability"),
      Project.countDocuments(),
      Project.aggregate([
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      FollowUp.countDocuments({ status: { $in: ["pending", "in_progress"] } }),
      FollowUp.countDocuments({
        status: { $in: ["pending", "in_progress"] },
        scheduledAt: {
          $gte: new Date(new Date().setHours(0, 0, 0, 0)),
          $lte: new Date(new Date().setHours(23, 59, 59, 999)),
        },
      }),
      Activity.find()
        .populate("performedBy", "firstName lastName email avatar")
        .sort({ createdAt: -1 })
        .limit(10),
      User.countDocuments({ status: "active" }),
      Notification.countDocuments({ recipient: req.user._id, isRead: false }),
      Invitation.countDocuments({ status: "pending", expiresAt: { $gt: new Date() } }),
      Project.find()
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
