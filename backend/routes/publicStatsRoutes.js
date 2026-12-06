import { Router } from 'express';
import { ManualSubscriptionRequestModel, UserModel } from '../models/index.js';
import { asyncHandler } from '../middleware/errors.js';

const router = Router();

router.get('/public/stats', asyncHandler(async (_req, res) => {
  const [registeredUsers, payingUserIds] = await Promise.all([
    UserModel.countDocuments({ platformOwner: { $ne: true }, deletedAt: null, status: { $ne: 'invited' } }),
    ManualSubscriptionRequestModel.distinct('userId', { status: 'approved' }),
  ]);
  res.set('Cache-Control', 'public, max-age=60');
  res.json({ data: { registeredUsers, payingCustomers: payingUserIds.length } });
}));

export default router;
