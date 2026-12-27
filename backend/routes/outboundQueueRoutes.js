import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { LeadModel, ProposalModel } from '../models/index.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errors.js';
import { audit } from '../services/auditService.js';

const router = Router();
router.use(requireAuth);
const outbound = { source: /^business-discovery:/, archivedAt: null };
const statuses = ['saved', 'contacted', 'replied', 'qualified', 'not-fit'];

router.get('/queue', requirePermission('leads:read'), asyncHandler(async (req, res) => {
  const workspaceId = req.user.workspaceId;
  const page = Math.min(1000, Math.max(1, Number(req.query.page) || 1));
  const limit = 10;
  const status = String(req.query.status || 'all');
  const filter = { workspaceId, ...outbound };
  if (status === 'won') filter.stage = 'Won';
  else if (status === 'due') { filter.stage = { $nin: ['Won', 'Lost'] }; filter.outboundStatus = { $ne: 'not-fit' }; filter.nextActionAt = { $lte: new Date() }; }
  else if (statuses.includes(status)) { filter.stage = { $nin: ['Won', 'Lost'] }; filter.outboundStatus = status === 'saved' ? { $in: ['saved', null] } : status; }
  const [items, total, leads] = await Promise.all([
    LeadModel.find(filter).sort({ nextActionAt: 1, createdAt: -1 }).skip((page - 1) * limit).limit(limit).select('name company email phone website service stage outboundStatus outboundLastContactAt nextAction nextActionAt customFields createdAt').lean(),
    LeadModel.countDocuments(filter),
    LeadModel.find({ workspaceId, ...outbound }).select('_id stage outboundStatus nextActionAt').lean(),
  ]);
  const leadIds = leads.map(lead => lead._id);
  const [paidIds, proposalSentIds] = leadIds.length ? await Promise.all([
    ProposalModel.distinct('leadId', { workspaceId, leadId: { $in: leadIds }, paymentStatus: { $in: ['Deposit paid', 'Partially paid', 'Paid in full'] } }),
    ProposalModel.distinct('leadId', { workspaceId, leadId: { $in: leadIds }, status: { $nin: ['Draft', 'draft'] } }),
  ]) : [[], []];
  const summary = { saved: leads.length, contacted: leads.filter(item => ['contacted','replied','qualified'].includes(item.outboundStatus)).length, replied: leads.filter(item => ['replied','qualified'].includes(item.outboundStatus)).length, qualified: leads.filter(item => item.outboundStatus === 'qualified' || item.stage === 'Won').length, won: leads.filter(item => item.stage === 'Won').length, proposalSent: proposalSentIds.length, paymentRecorded: paidIds.length, due: leads.filter(item => item.nextActionAt && new Date(item.nextActionAt) <= new Date() && !['Won','Lost'].includes(item.stage) && item.outboundStatus !== 'not-fit').length };
  res.json({ data: items, pagination: { page, pages: Math.ceil(total / limit), total }, summary });
}));

router.patch('/queue/:id', requirePermission('leads:write'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: { code: 'INVALID_LEAD_ID' } });
  const parsed = z.object({ status: z.enum(statuses), nextFollowUpAt: z.coerce.date().nullable().optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Choose a valid status and follow-up date.' } });
  const update = { outboundStatus: parsed.data.status, nextAction: parsed.data.status === 'not-fit' ? 'No further outreach' : parsed.data.status === 'qualified' ? 'Prepare a proposal' : parsed.data.status === 'replied' ? 'Reply to the prospect' : parsed.data.status === 'contacted' ? 'Wait for a reply' : 'Review this prospect' };
  if (parsed.data.status === 'not-fit') update.nextActionAt = null;
  if (parsed.data.status === 'contacted') update.outboundLastContactAt = new Date();
  if (parsed.data.nextFollowUpAt !== undefined) update.nextActionAt = parsed.data.nextFollowUpAt;
  const lead = await LeadModel.findOneAndUpdate({ _id: req.params.id, workspaceId: req.user.workspaceId, ...outbound, stage: { $nin: ['Won', 'Lost'] } }, { $set: update }, { new: true, runValidators: true }).lean();
  if (!lead) return res.status(404).json({ error: { code: 'OUTBOUND_LEAD_NOT_FOUND', message: 'This Outbound lead is unavailable.' } });
  await audit(req, 'outbound.lead.updated', 'lead', String(lead._id), { status: parsed.data.status }).catch(() => {});
  res.json({ data: lead });
}));
export default router;
