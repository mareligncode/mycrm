export const buildAccessibleProjectFilter = (userId) => ({
  $or: [
    { createdBy: userId },
    { projectManager: userId },
    { "teamMembers.user": userId },
  ],
});

export const canAccessProject = (project, userId) => {
  if (!project || !userId) return false;
  const uid = userId.toString();
  if (project.createdBy && (project.createdBy._id || project.createdBy).toString() === uid) {
    return true;
  }
  if (project.projectManager && (project.projectManager._id || project.projectManager).toString() === uid) {
    return true;
  }
  if (Array.isArray(project.teamMembers)) {
    return project.teamMembers.some(
      (m) => m.user && (m.user._id || m.user).toString() === uid
    );
  }
  return false;
};
