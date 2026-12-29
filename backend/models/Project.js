import mongoose from "mongoose";

export const DEFAULT_CLIENT_STAGES = [
  { key: "lead", label: "Lead", color: "#6366f1", order: 0 },
  { key: "contacted", label: "Contacted", color: "#0ea5e9", order: 1 },
  { key: "proposal", label: "Proposal", color: "#f59e0b", order: 2 },
  { key: "won", label: "Won", color: "#10b981", order: 3 },
  { key: "lost", label: "Lost", color: "#ef4444", order: 4 },
];

export const CUSTOM_FIELD_DATA_TYPES = [
  "text",
  "textarea",
  "number",
  "currency",
  "email",
  "phone",
  "date",
  "select",
  "boolean",
  "url",
];

const clientStageSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    color: { type: String, default: "#6366f1" },
    order: { type: Number, default: 0 },
  },
  { _id: false }
);

const customFieldSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    dataType: {
      type: String,
      enum: CUSTOM_FIELD_DATA_TYPES,
      default: "text",
    },
    required: { type: Boolean, default: false },
    options: [{ type: String, trim: true }],
    placeholder: { type: String, default: "" },
    defaultValue: { type: mongoose.Schema.Types.Mixed },
    order: { type: Number, default: 0 },
  },
  { _id: false }
);

const projectSchema = new mongoose.Schema({
  projectName: { type: String, required: true, trim: true },
  projectCode: { type: String, required: true, uppercase: true, trim: true },

  client: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Client",
    required: false,
  },

  clients: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: "Client",
  }],

  description: String,

  category: {
    type: String,
    enum: ["web", "mobile", "software", "consulting", "design", "other"],
    default: "software",
  },

  status: {
    type: String,
    enum: ["pending", "planning", "in_progress", "on_hold", "completed", "cancelled"],
    default: "pending",
  },

  priority: {
    type: String,
    enum: ["low", "medium", "high", "urgent"],
    default: "medium",
  },

  projectManager: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

  teamMembers: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    responsibility: String,
    assignedAt: { type: Date, default: Date.now },
  }],

  startDate: Date,
  deadline: Date,
  completedAt: Date,

  budget: {
    amount: Number,
    currency: { type: String, default: "ETB" },
  },

  progress: { type: Number, default: 0, min: 0, max: 100 },

  attachments: [{
    name: String,
    url: String,
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  }],

  requirements: [String],
  notes: String,

  clientStages: {
    type: [clientStageSchema],
    default: () => DEFAULT_CLIENT_STAGES.map((s) => ({ ...s })),
  },

  customFields: {
    type: [customFieldSchema],
    default: [],
  },

  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

projectSchema.index({ createdBy: 1, projectCode: 1 }, { unique: true });
projectSchema.index({ client: 1, status: 1 });
projectSchema.index({ clients: 1, status: 1 });
projectSchema.index({ projectManager: 1, deadline: 1 });

export default mongoose.model("Project", projectSchema);
