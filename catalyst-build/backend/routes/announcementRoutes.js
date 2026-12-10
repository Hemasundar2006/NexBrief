import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { UserModel } from '../models/index.js';
import { PlatformAnnouncement, PlatformAnnouncementRead } from '../models/platformAnnouncement.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errors.js';
import { uploadPlatformBanner } from '../services/cloudinaryService.js';
import { audit } from '../services/auditService.js';

const router = Router();
router.use('/announcements', requireAuth);
router.use('/admin/announcements', requireAuth);
const ownerOnly = (req, res, next) => req.user.platformOwner ? next() : res.status(403).json({ error: { code: 'PLATFORM_OWNER_REQUIRED' } });
const text = z.string().trim();
const audience = z.enum(['all', 'web-developer', 'video-editor', 'creative', 'user']);
const expiry = z.coerce.date().refine(value => value > new Date() && value < new Date(Date.now() + 90 * 86400000), 'Expiry must be within 90 days.');
const noticeInput = z.object({ title: text.min(3).max(120), message: text.min(5).max(1200), audience, userId: z.string().optional(), expiresAt: expiry });
const updateInput = z.object({ title: text.min(3).max(120), message: text.min(5).max(1200), expiresAt: expiry, image: z.string().regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/).max(700000) });
const id = value => mongoose.isValidObjectId(value);
const visible = req => ({ active: true, expiresAt: { $gt: new Date() }, $or: [{ audience: 'all' }, { audience: req.user.serviceRole === 'custom-service' ? 'creative' : req.user.serviceRole }, { audience: 'user', userId: req.user.id }] });

router.get('/announcements/notifications', asyncHandler(async (req, res) => {
  if (req.user.platformOwner) return res.json({ data: [], unread: 0 });
  const rows = await PlatformAnnouncement.find({ kind: 'notification', ...visible(req) }).sort({ createdAt: -1 }).limit(40).lean();
  const reads = await PlatformAnnouncementRead.find({ userId: req.user.id, announcementId: { $in: rows.map(row => row._id) } }).select('announcementId').lean();
  const readIds = new Set(reads.map(row => String(row.announcementId)));
  res.json({ data: rows.map(row => ({ ...row, read: readIds.has(String(row._id)) })), unread: rows.filter(row => !readIds.has(String(row._id))).length });
}));
router.patch('/announcements/notifications/:id/read', asyncHandler(async (req, res) => {
  if (!id(req.params.id) || req.user.platformOwner) return res.status(404).json({ error: { code: 'NOTIFICATION_NOT_FOUND' } });
  const row = await PlatformAnnouncement.findOne({ _id: req.params.id, kind: 'notification', ...visible(req) }).select('_id').lean();
  if (!row) return res.status(404).json({ error: { code: 'NOTIFICATION_NOT_FOUND' } });
  await PlatformAnnouncementRead.updateOne({ announcementId: row._id, userId: req.user.id }, { $setOnInsert: { readAt: new Date() } }, { upsert: true });
  res.json({ data: { read: true } });
}));
router.get('/announcements/updates', asyncHandler(async (req, res) => {
  if (req.user.platformOwner) return res.json({ data: [] });
  const rows = await PlatformAnnouncement.find({ kind: 'update', active: true, audience: 'all', expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 }).limit(50).select('title message imageUrl expiresAt createdAt').lean();
  res.json({ data: rows });
}));

router.get('/admin/announcements', ownerOnly, asyncHandler(async (_req, res) => {
  const rows = await PlatformAnnouncement.find({}).sort({ createdAt: -1 }).limit(100).select('-__v').lean();
  res.json({ data: rows });
}));
router.post('/admin/announcements/notifications', ownerOnly, asyncHandler(async (req, res) => {
  const parsed = noticeInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Enter a title, message, audience, and future expiry.' } });
  const { userId, ...values } = parsed.data;
  if (values.audience === 'user') {
    if (!id(userId)) return res.status(400).json({ error: { code: 'INVALID_RECIPIENT' } });
    const user = await UserModel.findOne({ _id: userId, platformOwner: { $ne: true }, deletedAt: null, status: 'active' }).select('_id').lean();
    if (!user) return res.status(404).json({ error: { code: 'RECIPIENT_NOT_FOUND' } });
  }
  const row = await PlatformAnnouncement.create({ ...values, kind: 'notification', userId: values.audience === 'user' ? userId : undefined, createdBy: req.user.id });
  await audit(req, 'platform.notification.sent', 'announcement', String(row._id), { audience: values.audience }).catch(() => {});
  res.status(201).json({ data: row });
}));
router.post('/admin/announcements/updates', ownerOnly, asyncHandler(async (req, res) => {
  const parsed = updateInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Add title, message, PNG/JPEG/WebP banner under 500 KB, and future expiry.' } });
  const upload = await uploadPlatformBanner(parsed.data.image);
  const row = await PlatformAnnouncement.create({ title: parsed.data.title, message: parsed.data.message, imageUrl: upload.secure_url, expiresAt: parsed.data.expiresAt, audience: 'all', kind: 'update', createdBy: req.user.id });
  await PlatformAnnouncement.create({ title: `New update: ${row.title}`, message: 'Open Updates to see what is new in NexBrief.', relatedUpdateId: row._id, expiresAt: row.expiresAt, audience: 'all', kind: 'notification', createdBy: req.user.id }).catch(error => console.error('[update-notification] delivery failed', { code: error?.code || 'DATABASE_ERROR' }));
  await audit(req, 'platform.update.published', 'announcement', String(row._id), {}).catch(() => {});
  res.status(201).json({ data: row });
}));
router.patch('/admin/announcements/:id/deactivate', ownerOnly, asyncHandler(async (req, res) => {
  if (!id(req.params.id)) return res.status(400).json({ error: { code: 'INVALID_ID' } });
  const row = await PlatformAnnouncement.findByIdAndUpdate(req.params.id, { $set: { active: false } }, { new: true });
  if (!row) return res.status(404).json({ error: { code: 'ANNOUNCEMENT_NOT_FOUND' } });
  if (row.kind === 'update') await PlatformAnnouncement.updateMany({ relatedUpdateId: row._id }, { $set: { active: false } });
  await audit(req, 'platform.announcement.deactivated', 'announcement', String(row._id), {}).catch(() => {});
  res.json({ data: row });
}));

export default router;
