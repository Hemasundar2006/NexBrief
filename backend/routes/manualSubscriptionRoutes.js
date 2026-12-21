import { Router } from "express";
import { createHash } from "node:crypto";
import { z } from "zod";
import { AccessCodeModel, ManualSubscriptionRequestModel, UserModel, WorkspaceModel } from "../models/index.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/errors.js";
import { getPlan, publicPlans } from "../config/plans.js";
import { sendManualPlanApprovedEmail, sendAdminPlanRequestEmail } from "../services/smtpService.js";
import { PlatformAnnouncement } from '../models/platformAnnouncement.js';

const router = Router();
const billing = z.object({ line1: z.string().trim().min(2).max(200), city: z.string().trim().min(2).max(80), state: z.string().trim().min(2).max(80), postalCode: z.string().trim().min(3).max(20), country: z.string().trim().min(2).max(80).default("India") });
const requestSchema = z.object({ planId: z.enum(["pro", "plus"]), billingCycle: z.enum(["MONTHLY", "YEARLY"]), customerName: z.string().trim().min(2).max(160), email: z.string().email().max(254), phone: z.string().trim().min(7).max(30), billingAddress: billing, utr: z.string().trim().min(4).max(120), paymentScreenshot: z.string().regex(/^data:image\/(png|jpe?g|webp);base64,/).max(16000000), accessCode: z.string().trim().max(40).optional() });

router.get("/manual-subscriptions/plans", requireAuth, asyncHandler(async (_req, res) => res.json({ data: publicPlans().filter(p => p.id !== "free"), qrUrl: process.env.MANUAL_PAYMENT_QR_URL || "" })));
router.post("/manual-subscriptions", requireAuth, requirePermission("workspace:manage"), asyncHandler(async (req, res) => {
  const parsed = requestSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Enter billing details, UTR, and a payment screenshot." } });
  const plan = getPlan(parsed.data.planId, parsed.data.billingCycle);
  const workspace = await WorkspaceModel.findById(req.user.workspaceId);
  const user = await UserModel.findById(req.user.id).select("name email").lean();
  if (!workspace || !user) return res.status(404).json({ error: { code: "ACCOUNT_NOT_FOUND", message: "Workspace not found." } });
  let accessCode;
  if (parsed.data.accessCode) {
    accessCode = await AccessCodeModel.findOne({ code: parsed.data.accessCode.toUpperCase(), active: true });
    if (!accessCode || accessCode.planId !== parsed.data.planId || (accessCode.maxUses > 0 && accessCode.approvedUses >= accessCode.maxUses)) return res.status(400).json({ error: { code: "INVALID_ACCESS_CODE", message: "This access code is invalid, inactive, full, or not for the selected plan." } });
  }
  const existing = await ManualSubscriptionRequestModel.findOne({ workspaceId: workspace._id, status: "pending" });
  if (existing) return res.status(409).json({ error: { code: "REQUEST_ALREADY_PENDING", message: "You already have a plan request awaiting review." } });
  const screenshotHash = createHash("sha256").update(parsed.data.paymentScreenshot).digest("hex");
  const duplicate = await ManualSubscriptionRequestModel.findOne({ $or: [{ screenshotHash }, { utr: parsed.data.utr }] }).lean();
  const signals = [];
  if (duplicate) signals.push("UTR or screenshot was submitted previously.");
  if (parsed.data.paymentScreenshot.length < 1200) signals.push("Screenshot is unusually small.");
  if (!/^[A-Za-z0-9\- ]{4,120}$/.test(parsed.data.utr)) signals.push("UTR format needs manual verification.");
  const riskScore = Math.min(100, signals.length * 35 + (duplicate ? 40 : 0));
  const row = await ManualSubscriptionRequestModel.create({ ...parsed.data, accessCode: accessCode?.code, email: parsed.data.email.toLowerCase(), workspaceId: workspace._id, userId: user._id, amount: plan.amount, currency: plan.currency, screenshotHash, riskScore, riskLevel: riskScore >= 70 ? "high" : riskScore >= 35 ? "review" : "low", reviewSignals: signals });
  sendAdminPlanRequestEmail({ id: String(row._id), name: user.name, email: user.email, plan: row.planId, billingCycle: row.billingCycle, amount: row.amount, currency: row.currency }).catch((error) => {
    console.error('[admin-plan-request-email] delivery failed', { code: error?.code || 'EMAIL_ERROR' });
  });
  res.status(201).json({ data: { id: row._id, status: row.status, amount: row.amount, message: "Payment submitted. The NexBrief admin will review it shortly." } });
}));
router.get("/manual-subscriptions/current", requireAuth, requirePermission("workspace:manage"), asyncHandler(async (req, res) => {
  const row = await ManualSubscriptionRequestModel.findOne({ workspaceId: req.user.workspaceId }).sort({ createdAt: -1 }).lean();
  res.json({ data: row });
}));

router.get("/admin/manual-subscriptions", requireAuth, asyncHandler(async (req, res) => {
  if (!req.user.platformOwner) return res.status(403).json({ error: { code: "PLATFORM_OWNER_REQUIRED" } });
  const status = ["pending", "approved", "rejected"].includes(req.query.status) ? req.query.status : undefined;
  const platformOwners = await UserModel.find({ platformOwner: true }).select("_id").lean();
  // Keep internal founder/test accounts out of paid-customer reporting. The
  // records remain intact for audit/history; they are simply not included in
  // paid counts, totals, or the approved ledger.
  const excludedNames = new Set(
    String(process.env.INTERNAL_BILLING_EXCLUDED_NAMES || "Hemasundar Maroti")
      .split(",")
      .map(value => value.trim().toLowerCase())
      .filter(Boolean),
  );
  const excludedEmails = new Set(
    String(process.env.INTERNAL_BILLING_EXCLUDED_EMAILS || "")
      .split(",")
      .map(value => value.trim().toLowerCase())
      .filter(Boolean),
  );
  const internalUsers = await UserModel.find({
    $or: [
      { name: { $in: [...excludedNames].map(name => new RegExp(`^${name.replace(/[.*+?^${}()|[\\]\\]/g, "\\\\$&")}$`, "i")) } },
      ...(excludedEmails.size ? [{ email: { $in: [...excludedEmails] } }] : []),
    ],
  }).select("_id").lean();
  const filter = status ? { status } : {};
  filter.userId = { $nin: [...platformOwners, ...internalUsers].map(owner => owner._id) };
  const rows = await ManualSubscriptionRequestModel.find(filter).populate("userId", "name email").sort({ createdAt: -1 }).limit(500).lean();
  res.json({ data: rows });
}));
router.get('/admin/access-codes', requireAuth, asyncHandler(async (req, res) => {
  if (!req.user.platformOwner) return res.status(403).json({ error: { code: 'PLATFORM_OWNER_REQUIRED' } });
  const rows = await AccessCodeModel.find({}).sort({ createdAt: -1 }).limit(500).lean();
  res.json({ data: rows });
}));
router.post('/admin/access-codes', requireAuth, asyncHandler(async (req, res) => {
  if (!req.user.platformOwner) return res.status(403).json({ error: { code: 'PLATFORM_OWNER_REQUIRED' } });
  const parsed = z.object({ code: z.string().trim().min(4).max(40), planId: z.enum(['pro', 'plus']), maxUses: z.coerce.number().int().min(0).max(100000).default(0) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Enter a valid code, plan, and maximum uses.' } });
  const code = parsed.data.code.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (code.length < 4) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Use at least 4 letters or numbers.' } });
  const row = await AccessCodeModel.create({ ...parsed.data, code, createdBy: req.user.id });
  res.status(201).json({ data: row });
}));
router.patch('/admin/access-codes/:id', requireAuth, asyncHandler(async (req, res) => {
  if (!req.user.platformOwner) return res.status(403).json({ error: { code: 'PLATFORM_OWNER_REQUIRED' } });
  const parsed = z.object({ active: z.boolean().optional(), maxUses: z.coerce.number().int().min(0).max(100000).optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR' } });
  const row = await AccessCodeModel.findByIdAndUpdate(req.params.id, { $set: parsed.data }, { new: true }).lean();
  if (!row) return res.status(404).json({ error: { code: 'ACCESS_CODE_NOT_FOUND' } });
  res.json({ data: row });
}));
router.patch("/admin/manual-subscriptions/:id", requireAuth, asyncHandler(async (req, res) => {
  if (!req.user.platformOwner) return res.status(403).json({ error: { code: "PLATFORM_OWNER_REQUIRED" } });
  const parsed = z.object({ action: z.enum(["approve", "reject"]), rejectionReason: z.string().trim().min(2).max(1000).optional() }).safeParse(req.body);
  if (!parsed.success || (parsed.data.action === "reject" && !parsed.data.rejectionReason)) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "A rejection reason is required when rejecting." } });
  const row = await ManualSubscriptionRequestModel.findById(req.params.id);
  if (!row) return res.status(404).json({ error: { code: "REQUEST_NOT_FOUND", message: "Manual plan request not found." } });
  if (row.status !== "pending") return res.status(409).json({ error: { code: "REQUEST_ALREADY_REVIEWED", message: "This request has already been reviewed." } });
  const now = new Date();
  row.status = parsed.data.action === "approve" ? "approved" : "rejected";
  row.rejectionReason = parsed.data.rejectionReason || undefined; row.reviewedBy = req.user.id; row.reviewedAt = now;
  if (row.status === "approved") row.approvedAt = now;
  await row.save();
  if (row.status === "approved") {
    if (row.accessCode) {
      const code = await AccessCodeModel.findOneAndUpdate({ code: row.accessCode, active: true, $or: [{ maxUses: 0 }, { $expr: { $lt: ['$approvedUses', '$maxUses'] } }] }, { $inc: { approvedUses: 1, ...(row.planId === 'pro' ? { approvedProUses: 1 } : { approvedPlusUses: 1 }) }, $set: { lastUsedAt: now } }, { new: true });
      if (!code) return res.status(409).json({ error: { code: 'ACCESS_CODE_FULL', message: 'This access code reached its approved-use limit.' } });
    }
    const expiresAt = new Date(now); expiresAt.setMonth(expiresAt.getMonth() + (row.billingCycle === "YEARLY" ? 12 : 1));
    await WorkspaceModel.findByIdAndUpdate(row.workspaceId, { $set: { plan: row.planId, billingStatus: "active", subscriptionId: `manual_${row._id}`, subscriptionStatus: "MANUAL_APPROVED", billingCycle: row.billingCycle, subscriptionAmount: row.amount, subscriptionCurrency: row.currency, activatedAt: now, expiresAt, paidThrough: expiresAt, autoRenew: false } });
    await PlatformAnnouncement.create({ kind: 'notification', title: `${row.planId === 'plus' ? 'Plus' : 'Pro'} access approved`, message: `Your ${row.planId === 'plus' ? 'Plus' : 'Pro'} plan is active. You can review your plan and usage in Billing.`, audience: 'user', userId: row.userId, expiresAt, createdBy: req.user.id }).catch(error => console.error('[plan-notification] delivery failed', { code: error?.code || 'DATABASE_ERROR' }));
    try { await sendManualPlanApprovedEmail({ to: row.email, name: row.customerName, plan: row.planId.toUpperCase(), billingCycle: row.billingCycle, amount: row.amount, expiresAt }); } catch (error) { console.error("[manual-plan-email] delivery failed", { code: error?.code || "EMAIL_ERROR" }); }
  } else {
    await PlatformAnnouncement.create({ kind: 'notification', title: 'Plan request needs attention', message: `Your ${row.planId === 'plus' ? 'Plus' : 'Pro'} request was declined. Reason: ${row.rejectionReason}`, audience: 'user', userId: row.userId, expiresAt: new Date(now.getTime() + 30 * 86400000), createdBy: req.user.id }).catch(error => console.error('[plan-notification] delivery failed', { code: error?.code || 'DATABASE_ERROR' }));
  }
  res.json({ data: row });
}));
export default router;
