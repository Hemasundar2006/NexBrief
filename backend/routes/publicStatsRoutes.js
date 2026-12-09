import { Router } from 'express';
import { ManualSubscriptionRequestModel, UserModel } from '../models/index.js';
import { asyncHandler } from '../middleware/errors.js';
import { redisGetJson, redisSetJson } from '../services/redisService.js';

const router = Router();

router.get('/public/stats', asyncHandler(async (_req, res) => {
  const cached = await redisGetJson('public:stats');
  if (cached) {
    res.set('Cache-Control', 'public, max-age=60');
    return res.json({ data: cached });
  }
  const [registeredUsers, payingUserIds] = await Promise.all([
    UserModel.countDocuments({ platformOwner: { $ne: true }, deletedAt: null, status: { $ne: 'invited' } }),
    ManualSubscriptionRequestModel.distinct('userId', { status: 'approved' }),
  ]);
  res.set('Cache-Control', 'public, max-age=60');
  const data = { registeredUsers, payingCustomers: payingUserIds.length };
  await redisSetJson('public:stats', data, 60);
  res.json({ data });
}));

export default router;
