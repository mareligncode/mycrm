import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv, toCsv, sanitizeCsvCell } from "../utils/csv.js";
import { computePipelineForecast, DEAL_STAGE_TO_CLIENT_STATUS } from "../controllers/dealController.js";
import { DEAL_STAGES } from "../models/Deal.js";
import Client from "../models/Client.js";
import Project from "../models/Project.js";
import { normalizeProjectPayload } from "../controllers/projectController.js";
import {
  normalizeClientStages,
  normalizeCustomFields,
  validateAndCoerceCustomValues,
} from "../utils/projectSchema.js";
import User from "../models/User.js";
import Invitation from "../models/Invitation.js";
import { buildAccessibleProjectFilter, canAccessProject } from "../utils/projectAccess.js";
import { escapeRegex, isValidEmail, isValidObjectId, parsePagination } from "../middleware/validate.js";
import { createRateLimiter } from "../middleware/security.js";
import connectDB from "../config/db.js";

test("CSV serializer neutralizes formula injection and escapes quotes/newlines", () => {
  assert.equal(sanitizeCsvCell("=CMD()"), "'=CMD()");
  assert.equal(sanitizeCsvCell("+1234"), "'+1234");
  assert.equal(sanitizeCsvCell("-SUM(A1)"), "'-SUM(A1)");
  assert.equal(sanitizeCsvCell("@mention"), "'@mention");
  assert.equal(sanitizeCsvCell('Acme, "Inc"'), '"Acme, ""Inc"""');

  const csv = toCsv(
    [
      { key: "name", label: "name" },
      { key: "note", label: "note" },
    ],
    [{ name: "Abebe", note: "=1+1" }]
  );
  assert.equal(csv, "name,note\r\nAbebe,'=1+1");
});

test("CSV parser handles quoted commas, escaped quotes, and BOM", () => {
  const raw = '\uFEFFclientName,companyName,estimatedValue\r\n"Abebe, K.","Acme ""Pro"" PLC",5000\r\nSara,Beta,2500';
  const rows = parseCsv(raw);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].clientName, "Abebe, K.");
  assert.equal(rows[0].companyName, 'Acme "Pro" PLC');
  assert.equal(rows[0].estimatedValue, "5000");
  assert.equal(rows[1].clientName, "Sara");
});

test("computePipelineForecast computes open pipeline, weighted forecast, won revenue, and win rate", () => {
  const forecast = computePipelineForecast([
    { stage: "qualified", amount: 10000, probability: 20 },
    { stage: "negotiation", amount: 20000, probability: 80 },
    { stage: "closed_won", amount: 15000, probability: 100 },
    { stage: "closed_lost", amount: 5000, probability: 0 },
  ]);

  assert.equal(forecast.totalDeals, 4);
  assert.equal(forecast.openCount, 2);
  assert.equal(forecast.wonCount, 1);
  assert.equal(forecast.lostCount, 1);
  assert.equal(forecast.openPipelineValue, 30000);
  assert.equal(forecast.weightedForecast, 18000);
  assert.equal(forecast.wonRevenue, 15000);
  assert.equal(forecast.winRate, 50);
});

test("Validation helpers escape regex, validate emails, objectIds, and clamp pagination", () => {
  assert.equal(escapeRegex("a.b+c*(test)"), "a\\.b\\+c\\*\\(test\\)");
  assert.equal(isValidEmail("user@example.com"), true);
  assert.equal(isValidEmail("not-an-email"), false);
  assert.equal(isValidObjectId("507f1f77bcf86cd799439011"), true);
  assert.equal(isValidObjectId("invalid-id"), false);

  const p = parsePagination({ page: "-3", limit: "999" }, 20, 100);
  assert.deepEqual(p, { page: 1, limit: 100, skip: 0 });
});

test("Rate limiter allows requests within quota and blocks excess with 429", () => {
  const limiter = createRateLimiter({ windowMs: 60_000, max: 2, message: "Blocked" });
  const makeRes = () => {
    const res = {
      statusCode: 200,
      headers: {},
      body: null,
      setHeader(k, v) { this.headers[k] = v; },
      status(code) { this.statusCode = code; return this; },
      json(payload) { this.body = payload; return this; },
    };
    return res;
  };

  let nextCalls = 0;
  const req = { ip: "127.0.0.1", baseUrl: "/api/auth" };

  limiter(req, makeRes(), () => { nextCalls += 1; });
  limiter(req, makeRes(), () => { nextCalls += 1; });

  const blockedRes = makeRes();
  limiter(req, blockedRes, () => { nextCalls += 1; });

  assert.equal(nextCalls, 2);
  assert.equal(blockedRes.statusCode, 429);
  assert.equal(blockedRes.body.success, false);
});

test("DEAL_STAGE_TO_CLIENT_STATUS maps every deal stage to a valid client status", () => {
  const clientStatusEnum = Client.schema.path("status").enumValues;
  for (const stage of DEAL_STAGES) {
    const mapped = DEAL_STAGE_TO_CLIENT_STATUS[stage];
    assert.ok(mapped, `Missing client status mapping for deal stage: ${stage}`);
    assert.ok(
      clientStatusEnum.includes(mapped),
      `Mapped client status "${mapped}" is not in Client status enum`
    );
  }
  assert.equal(DEAL_STAGE_TO_CLIENT_STATUS.closed_won, "won");
  assert.equal(DEAL_STAGE_TO_CLIENT_STATUS.closed_lost, "lost");
});

test("normalizeProjectPayload and Project schema support multiple clients", async () => {
  const c1 = "507f1f77bcf86cd799439011";
  const c2 = "507f1f77bcf86cd799439012";

  const normalized = normalizeProjectPayload({
    projectName: "Multi-Client Rollout",
    projectCode: "MCR-01",
    clients: [c1, c2, c1],
    budget: 25000,
    teamMembers: [c1],
  });

  assert.equal(normalized.client, c1);
  assert.deepEqual(normalized.clients, [c1, c2]);
  assert.deepEqual(normalized.budget, { amount: 25000 });
  assert.deepEqual(normalized.teamMembers, [{ user: c1 }]);

  const doc = new Project({ ...normalized, createdBy: c1 });
  await doc.validate();
  assert.equal(doc.clients.length, 2);
});

test("connectDB rejects immediately with a clear error when MONGO_URI is missing", async () => {
  const prevUri = process.env.MONGO_URI;
  delete process.env.MONGO_URI;
  try {
    await assert.rejects(() => connectDB(), /MONGO_URI environment variable is not configured/);
  } finally {
    if (prevUri !== undefined) process.env.MONGO_URI = prevUri;
  }
});

test("Project schema normalizes custom clientStages and customFields datatypes", () => {
  const stages = normalizeClientStages([
    { label: "New Inquiry", color: "#6366f1" },
    { label: "Demo Scheduled", color: "#0ea5e9" },
  ]);
  assert.equal(stages.length, 2);
  assert.equal(stages[0].key, "new_inquiry");
  assert.equal(stages[1].key, "demo_scheduled");

  const fields = normalizeCustomFields([
    { label: "Monthly Budget", dataType: "currency", required: true },
    { label: "Plan Tier", dataType: "select", options: ["Starter", "Pro"] },
    { label: "Active Contract", dataType: "boolean" },
  ]);
  assert.equal(fields.length, 3);
  assert.equal(fields[0].key, "monthly_budget");
  assert.equal(fields[1].dataType, "select");
  assert.deepEqual(fields[1].options, ["Starter", "Pro"]);

  const bad = validateAndCoerceCustomValues(fields, { monthly_budget: "not-a-number" });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.length >= 1);

  const good = validateAndCoerceCustomValues(fields, {
    monthly_budget: "1500",
    plan_tier: "Pro",
    active_contract: "true",
  });
  assert.equal(good.valid, true);
  assert.deepEqual(good.values, {
    monthly_budget: 1500,
    plan_tier: "Pro",
    active_contract: true,
  });
});

test("User model allows Google OAuth users without a password", async () => {
  const googleUser = new User({
    firstName: "Sara",
    lastName: "Bekele",
    email: "sara.google@example.com",
    googleId: "google-sub-123",
    authProvider: "google",
  });
  await googleUser.validate();
  assert.equal(googleUser.authProvider, "google");
  assert.equal(await googleUser.matchPassword("anything"), false);
});

test("SaaS project access helpers isolate projects per creator and team members", () => {
  const ownerId = "507f1f77bcf86cd799439011";
  const teammateId = "507f1f77bcf86cd799439012";
  const strangerId = "507f1f77bcf86cd799439013";

  const filter = buildAccessibleProjectFilter(ownerId);
  assert.equal(filter.$or.length, 3);

  const project = {
    createdBy: ownerId,
    teamMembers: [{ user: teammateId }],
  };

  assert.equal(canAccessProject(project, ownerId), true);
  assert.equal(canAccessProject(project, teammateId), true);
  assert.equal(canAccessProject(project, strangerId), false);
});

test("Invitation model supports per-project email and shareable link invitations", async () => {
  const userId = "507f1f77bcf86cd799439011";
  const projectId = "507f1f77bcf86cd799439012";
  const expiresAt = new Date(Date.now() + 86_400_000);

  const linkInvite = new Invitation({
    inviteMethod: "link",
    role: "sales",
    project: projectId,
    tokenHash: "abc123hash",
    invitedBy: userId,
    maxUses: 5,
    expiresAt,
  });
  await linkInvite.validate();
  assert.equal(linkInvite.inviteMethod, "link");
  assert.equal(linkInvite.usesCount, 0);
  assert.equal(linkInvite.maxUses, 5);

  const emailInviteMissingEmail = new Invitation({
    inviteMethod: "email",
    role: "member",
    project: projectId,
    tokenHash: "def456hash",
    invitedBy: userId,
    expiresAt,
  });
  await assert.rejects(() => emailInviteMissingEmail.validate(), /email/);
});

test("Client model preserves lead phase transitions in stageHistory", async () => {
  const userId = "507f1f77bcf86cd799439011";
  const projectId = "507f1f77bcf86cd799439012";

  const client = new Client({
    project: projectId,
    clientName: "Acme Lead",
    stage: "proposal",
    createdBy: userId,
    stageHistory: [
      { stage: "lead", label: "Lead", fromStage: null, movedBy: userId, note: "Initial stage" },
      { stage: "contacted", label: "Contacted", fromStage: "lead", movedBy: userId, note: "Called" },
      { stage: "proposal", label: "Proposal", fromStage: "contacted", movedBy: userId, note: "Sent deck" },
    ],
  });

  await client.validate();
  assert.equal(client.stageHistory.length, 3);
  assert.equal(client.stageHistory[0].stage, "lead");
  assert.equal(client.stageHistory[2].fromStage, "contacted");
  assert.equal(client.stage, "proposal");
});
