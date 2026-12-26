import { Router } from "express";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { CertificateModel } from "../models/index.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/errors.js";

const router = Router();
const certificateInput = z.object({
  recipient: z.string().trim().min(1).max(60),
  internshipRole: z.string().trim().min(1).max(55),
  startDate: z.string().date(),
  endDate: z.string().date(),
  issueDate: z.string().date(),
  udyam: z.string().trim().toUpperCase().regex(/^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/),
  signer: z.string().trim().min(1).max(44),
  role: z.string().trim().min(1).max(44),
}).refine(d => d.startDate <= d.endDate && d.endDate <= d.issueDate);

router.post("/platform/certificates", requireAuth, asyncHandler(async (req, res) => {
  if (!req.user.platformOwner) return res.status(403).json({ error: { code: "PLATFORM_OWNER_REQUIRED" } });
  const parsed = certificateInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", details: parsed.error.flatten() } });
  const certificate = await CertificateModel.create({
    ...parsed.data, createdBy: req.user.id,
    certificateId: `NB-${parsed.data.issueDate.slice(0,4)}-${randomBytes(10).toString('hex').toUpperCase()}`,
    title: 'Certificate of Completion',
    achievement: `Completed an internship with NexBrief in the role of ${parsed.data.internshipRole}.`,
  });
  res.status(201).json({ data: { ...certificate.toObject(), id: String(certificate._id) } });
}));

router.get("/public/certificates/:certificateId", asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const certificate = await CertificateModel.findOne({ certificateId: String(req.params.certificateId).toUpperCase() }).select("-_id certificateId recipient title achievement issueDate signer role status internshipRole startDate endDate udyam").lean();
  if (!certificate) return res.status(404).json({ error: { code: "CERTIFICATE_NOT_FOUND", message: "Certificate not found." } });
  res.json({ data: certificate });
}));

export default router;
