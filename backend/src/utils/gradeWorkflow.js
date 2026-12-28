const READ_ONLY_WORKFLOW_STATUSES = new Set(["locked", "published"]);

const isGradeReadOnly = (workflowStatus) =>
  READ_ONLY_WORKFLOW_STATUSES.has(String(workflowStatus || "").toLowerCase());

module.exports = { isGradeReadOnly };
