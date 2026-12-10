import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errors.js';
import { rateLimit } from '../middleware/security.js';
import { audit } from '../services/auditService.js';

const router = Router();
const eventInput = z.object({
  event: z.enum(['impression', 'dismiss', 'click', 'conversion']),
  source: z.enum(['timer', 'limit', 'feature']).default('timer'),
  feature: z.string().trim().max(80).optional(),
});

router.post('/', requireAuth, rateLimit(60, 60000), asyncHandler(async (req, res) => {
  const parsed = eventInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid upgrade event.' } });
  const { event, source, feature } = parsed.data;
  await audit(req, `upgrade_prompt.${event}`, 'upgrade_prompt', null, { source, feature: feature || null }).catch(() => {});
  return res.status(204).end();
}));

export default router;
