import { Router } from "express";
import {
  generateOutreach,
  getAudit,
  getDiscoveryJob,
  getLatestAudit,
  listBusinesses,
  refreshBusinessContact,
  saveBusiness,
  startAudit,
  startDiscovery,
  updateProspecting,
  usage,
} from "../controllers/discoveryController.js";
import { requireAuth, requirePermission } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/errors.js";
import { rateLimit } from "../middleware/security.js";

const router = Router();
router.use(requireAuth);
router.get("/usage", asyncHandler(usage));
router.post(
  "/discoveries",
  requirePermission("leads:read"),
  asyncHandler(startDiscovery),
);
router.get(
  "/discoveries/:id",
  requirePermission("leads:read"),
  asyncHandler(getDiscoveryJob),
);
router.get(
  "/businesses",
  requirePermission("leads:read"),
  asyncHandler(listBusinesses),
);
router.patch(
  "/businesses/:id/prospecting",
  requirePermission("leads:write"),
  asyncHandler(updateProspecting),
);
router.post(
  "/businesses/:id/contacts",
  requirePermission("leads:read"),
  rateLimit(3, 60000),
  asyncHandler(refreshBusinessContact),
);
router.post(
  "/businesses/:id/audit",
  requirePermission("leads:read"),
  asyncHandler(startAudit),
);
router.get("/businesses/:id/audit/latest", requirePermission("leads:read"), asyncHandler(getLatestAudit));
router.get(
  "/audits/:id",
  requirePermission("leads:read"),
  asyncHandler(getAudit),
);
router.post(
  "/businesses/:id/save-to-crm",
  requirePermission("leads:write"),
  asyncHandler(saveBusiness),
);
router.post(
  "/businesses/:id/outreach",
  requirePermission("outreach:generate"),
  asyncHandler(generateOutreach),
);
export default router;
