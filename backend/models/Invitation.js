import mongoose from "mongoose";

const invitationSchema = new mongoose.Schema({
  email: {
    type: String,
    lowercase: true,
    trim: true,
    required: function () {
      return this.inviteMethod !== "link";
    },
  },

  inviteMethod: {
    type: String,
    enum: ["email", "link"],
    default: "email",
  },

  role: {
    type: String,
    enum: ["admin", "manager", "sales", "developer", "member"],
    default: "member",
  },

  tokenHash: { type: String, required: true, select: false },

  invitedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },

  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Project",
    index: true,
  },

  status: {
    type: String,
    enum: ["pending", "accepted", "expired", "revoked"],
    default: "pending",
  },

  usesCount: { type: Number, default: 0 },
  maxUses: { type: Number, default: null },
  acceptedBy: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
  }],

  expiresAt: { type: Date, required: true },
  acceptedAt: Date,
}, { timestamps: true });

invitationSchema.index({ email: 1, status: 1 });
invitationSchema.index({ project: 1, status: 1 });

export default mongoose.model("Invitation", invitationSchema);
