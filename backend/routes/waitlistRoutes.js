import { Router } from 'express';
import { z } from 'zod';
import { FeedbackModel, UserModel, WaitlistModel, WorkspaceModel } from '../models/index.js';
import { effectiveWorkspacePlan } from '../config/plans.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errors.js';
import { rateLimit } from '../middleware/security.js';
import { sendBetaAccessEmail } from '../services/smtpService.js';

const router = Router();
const waitlistSchema = z.object({ name: z.string().trim().min(2).max(120), email: z.string().trim().email().max(254), profession: z.enum(['web-developer', 'video-editor', 'creative']), monthlyClientVolume: z.string().trim().min(1).max(80), currentMethod: z.string().trim().min(2).max(160), heardFrom: z.string().trim().min(2).max(160), expectedUse: z.string().trim().min(2).max(1000), consent: z.literal(true) });
const feedbackSchema = z.object({ difficulty: z.string().trim().min(2).max(1000), dislikedFeature: z.string().trim().min(2).max(1000), desiredFeature: z.string().trim().min(2).max(1000), recommend: z.enum(['yes', 'maybe', 'no']) });
const contextualFeedbackSchema = feedbackSchema.extend({ context: z.enum(['outbound', 'inbound', 'ai-drafts', 'lead-saved', 'general']).default('general') });

router.get('/waitlist/count', asyncHandler(async (_req, res) => {
  const [submitted, capacity] = await Promise.all([WaitlistModel.countDocuments({ status: { $ne: 'rejected' } }), Promise.resolve(Number(process.env.WAITLIST_CAPACITY || 100))]);
  res.json({ data: { submitted, capacity, remaining: Math.max(0, capacity - submitted) } });
}));
router.post('/waitlist', rateLimit(5, 3600000), asyncHandler(async (req, res) => {
  const parsed = waitlistSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Please complete every waitlist field and consent checkbox.' } });
  const data = { ...parsed.data, email: parsed.data.email.toLowerCase() };
  const existing = await WaitlistModel.findOne({ email: data.email });
  if (existing) return res.status(409).json({ error: { code: 'ALREADY_WAITLISTED', message: 'This email is already on the NexBrief beta waitlist.' } });
  const capacity = Number(process.env.WAITLIST_CAPACITY || 100);
  if (await WaitlistModel.countDocuments({ status: { $ne: 'rejected' } }) >= capacity) return res.status(409).json({ error: { code: 'WAITLIST_FULL', message: 'The current beta cohort is full.' } });
  await WaitlistModel.create(data);
  res.status(201).json({ data: { submitted: true } });
}));
router.post('/feedback', requireAuth, rateLimit(5, 3600000), asyncHandler(async (req, res) => {
  const parsed = feedbackSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Please answer each feedback question.' } });
  const user = await UserModel.findById(req.user.id).select('email').lean();
  const waitlist = user && await WaitlistModel.findOne({ email: user.email }).select('_id').lean();
  const data = await FeedbackModel.create({ ...parsed.data, email: user.email, userId: req.user.id, waitlistId: waitlist?._id });
  res.status(201).json({ data: { id: data._id, submitted: true } });
}));

router.post('/feedback/paid', requireAuth, rateLimit(5, 3600000), asyncHandler(async (req, res) => {
  const parsed = feedbackSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Please answer each feedback question.' } });
  const [user, workspace] = await Promise.all([
    UserModel.findById(req.user.id).select('email workspaceId').lean(),
    WorkspaceModel.findById(req.user.workspaceId).select('plan subscriptionId expiresAt').lean(),
  ]);
  if (!user || !workspace || String(user.workspaceId) !== String(workspace._id)) return res.status(404).json({ error: { code: 'ACCOUNT_NOT_FOUND', message: 'Account not found.' } });
  const plan = effectiveWorkspacePlan(workspace);
  if (!['pro', 'plus'].includes(plan)) return res.status(403).json({ error: { code: 'PAID_PLAN_REQUIRED', message: 'This feedback form is for active Pro and Plus members.' } });
  const row = await FeedbackModel.create({ ...parsed.data, email: user.email, userId: user._id, source: 'paid-landing', planAtSubmission: plan });
  res.status(201).json({ data: { id: row._id, submitted: true } });
}));

router.post('/feedback/contextual', requireAuth, rateLimit(3, 7 * 86400000), asyncHandler(async (req, res) => {
  const parsed = contextualFeedbackSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Please answer each feedback question.' } });
  const [user, workspace] = await Promise.all([
    UserModel.findById(req.user.id).select('email').lean(),
    WorkspaceModel.findById(req.user.workspaceId).select('plan subscriptionId expiresAt').lean(),
  ]);
  if (!user) return res.status(404).json({ error: { code: 'ACCOUNT_NOT_FOUND', message: 'Account not found.' } });
  const row = await FeedbackModel.create({ ...parsed.data, email: user.email, userId: req.user.id, source: 'contextual', planAtSubmission: workspace ? effectiveWorkspacePlan(workspace) : 'free' });
  res.status(201).json({ data: { id: row._id, submitted: true } });
}));

router.get('/admin/waitlist', requireAuth, asyncHandler(async (req, res) => {
  if (!req.user.platformOwner) return res.status(403).json({ error: { code: 'PLATFORM_OWNER_REQUIRED' } });
  const rows = await WaitlistModel.find({}).sort({ createdAt: -1 }).limit(500).lean();
  res.json({ data: rows });
}));
router.patch('/admin/waitlist/:id', requireAuth, asyncHandler(async (req, res) => {
  if (!req.user.platformOwner) return res.status(403).json({ error: { code: 'PLATFORM_OWNER_REQUIRED' } });
  const action = z.object({ status: z.enum(['pending', 'approved', 'rejected']).optional(), grantProDays: z.number().int().min(1).max(90).optional() }).safeParse(req.body);
  if (!action.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR' } });
  const existing = await WaitlistModel.findById(req.params.id).lean();
  if (!existing) return res.status(404).json({ error: { code: 'WAITLIST_ENTRY_NOT_FOUND' } });
  const update = { reviewedAt: new Date(), reviewedBy: req.user.id };
  let shouldEmail = false;
  if (action.data.status) update.status = action.data.status;
  if (action.data.grantProDays) { update.proGrantedAt = existing.proGrantedAt || new Date(); update.betaAccessUntil = existing.betaAccessUntil || new Date(Date.now() + action.data.grantProDays * 86400000); update.status = 'approved'; shouldEmail = !existing.proGrantedAt; }
  const row = await WaitlistModel.findByIdAndUpdate(req.params.id, { $set: update }, { new: true }).lean();
  if (shouldEmail) { try { await sendBetaAccessEmail({to:row.email,name:row.name,expiresAt:row.betaAccessUntil}); } catch (error) { return res.json({ data: row, warning: error.code === 'SMTP_NOT_CONFIGURED' ? 'Pro access was granted, but SMTP is not configured, so the email was not sent.' : 'Pro access was granted, but the access email could not be sent.' }); } }
  res.json({ data: row, emailSent: shouldEmail });
}));
router.get('/admin/feedback', requireAuth, asyncHandler(async (req, res) => {
  if (!req.user.platformOwner) return res.status(403).json({ error: { code: 'PLATFORM_OWNER_REQUIRED' } });
  const rows = await FeedbackModel.find({}).sort({ createdAt: -1 }).limit(500).lean();
  res.json({ data: rows });
}));

router.get('/feedback/public', asyncHandler(async (_req, res) => {
  const rows = await FeedbackModel.find({ status: 'completed' }).sort({ updatedAt: -1 }).limit(12).populate('userId', 'serviceRole').lean();
  const labels = { 'web-developer': 'Web developer', 'video-editor': 'Video editor', creative: 'Independent creative' };
  res.json({ data: rows.map(row => ({ initials: 'NB', role: labels[row.userId?.serviceRole] || 'NexBrief member', title: 'Member feedback', quote: row.desiredFeature, label: 'Verified feedback' })) });
}));
router.patch('/admin/feedback/:id', requireAuth, asyncHandler(async (req, res) => {
  if (!req.user.platformOwner) return res.status(403).json({ error: { code: 'PLATFORM_OWNER_REQUIRED' } });
  const parsed = z.object({ status: z.enum(['new', 'reviewed', 'planned', 'completed']) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR' } });
  const row = await FeedbackModel.findByIdAndUpdate(req.params.id, { $set: parsed.data }, { new: true }).lean();
  if (!row) return res.status(404).json({ error: { code: 'FEEDBACK_NOT_FOUND' } });
  res.json({ data: row });
}));
export default router;
