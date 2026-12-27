import { z } from "zod";
import {
  DiscoveredBusinessModel,
  DiscoveryJobModel,
  LeadModel,
  OutreachDraftModel,
  WebsiteAuditModel,
} from "../models/index.js";
import { auditWebsite } from "../services/websiteAuditService.js";
import { discoverBusinesses } from "../services/discoveryService.js";
import { findPublicContact, isBusinessWebsite } from "../services/publicContactService.js";
import {
  confirmQuota,
  getUsage,
  releaseQuota,
  reserveQuota,
  settleQuota,
} from "../services/quotaService.js";
import { audit } from "../services/auditService.js";
import { aiConfig, chatCompletion } from "../../ai-service/client.js";

const discoverySchema = z.object({
  country: z.string().trim().min(2).max(80),
  state: z.string().trim().max(80).optional(),
  city: z.string().trim().min(2).max(100),
  category: z.string().trim().min(2).max(120),
  keywords: z.string().trim().max(200).optional(),
  searchMode: z.enum(["standard", "portfolio"]).default("standard"),
  portfolioUrl: z.string().trim().url().max(500).optional(),
  portfolioSummary: z.string().trim().max(1200).optional(),
  role: z.enum(["web-developer", "video-editor"]).default("web-developer"),
  platform: z.string().trim().max(80).optional(),
  contentType: z.string().trim().max(120).optional(),
  postingFrequency: z.string().trim().max(80).optional(),
  serviceNeed: z.string().trim().max(160).optional(),
  limit: z.number().int().min(1).max(100).default(20),
}).superRefine((value, context) => {
  if (value.searchMode === "portfolio" && !value.portfolioUrl && !value.portfolioSummary && !value.keywords) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["portfolioSummary"], message: "Add a portfolio link or a short description of your work." });
  }
});
const prospectingUpdateSchema = z.object({
  status: z.enum(["new", "reviewed", "contacted", "replied", "qualified", "not-fit"]).optional(),
  nextFollowUpAt: z.coerce.date().nullable().optional(),
  note: z.string().trim().max(1000).optional(),
});
const outreachSchema = z.object({
  kind: z
    .enum(["cold-email", "proposal", "follow-up", "linkedin", "whatsapp"])
    .default("cold-email"),
  language: z.enum(["english", "telugu", "tenglish"]).default("english"),
  tone: z.enum(["friendly", "professional", "short"]).default("friendly"),
  instruction: z.string().trim().max(500).optional(),
});
const id = (value) => String(value);

function hasDirectContact(business) {
  return Boolean(business?.publicContact?.email || business?.publicContact?.phone);
}

function limitDirectContacts(businesses, capacity) {
  let revealed = 0;
  return {
    businesses: businesses.map((business) => {
      if (!hasDirectContact(business) || revealed < capacity) {
        if (hasDirectContact(business)) revealed += 1;
        return { ...business, contactRevealed: hasDirectContact(business) };
      }
      return { ...business, contactRevealed: false };
    }),
    revealed,
  };
}

async function runDiscovery(job, reservationId, contactReservationId, contactCapacity) {
  await DiscoveryJobModel.updateOne(
    { _id: job._id },
    { $set: { status: "running", startedAt: new Date() } },
  );
  try {
    const found = await discoverBusinesses(job.query);
    const { businesses, revealed } = limitDirectContacts(found, contactCapacity);
    if (businesses.length) {
      const provider = process.env.BUSINESS_DISCOVERY_PROVIDER_NAME || "configured-provider";
      await DiscoveredBusinessModel.bulkWrite(businesses.map((business) => {
        const { contactRevealed, ...payload } = business;
        const update = {
          $set: { ...payload, jobId: job._id },
        };
        if (contactRevealed) update.$set.contactRevealed = true;
        return {
        updateOne: {
          filter: { workspaceId: job.workspaceId, provider, providerId: business.providerId },
          update,
          upsert: true,
        },
        };
      }));
    }
    await DiscoveryJobModel.updateOne(
      { _id: job._id },
      {
        $set: {
          status: "completed",
          resultCount: businesses.length,
          completedAt: new Date(),
        },
      },
    );
    await settleQuota(reservationId, businesses.length);
    await settleQuota(contactReservationId, revealed);
  } catch (error) {
    await DiscoveryJobModel.updateOne(
      { _id: job._id },
      {
        $set: {
          status: "failed",
          errorCode: error.code || "DISCOVERY_FAILED",
          errorMessage: error.message,
          completedAt: new Date(),
        },
      },
    );
    await releaseQuota(reservationId);
    await releaseQuota(contactReservationId);
  }
}
export async function startDiscovery(req, res) {
  const value = discoverySchema.safeParse(req.body);
  if (!value.success)
    return res.status(400).json({
      error: { code: "VALIDATION_ERROR", details: value.error.flatten() },
    });
  const accountRole = req.user.serviceRole;
  if (!["web-developer", "video-editor"].includes(accountRole))
    return res.status(403).json({ error: { code: "OUTBOUND_ROLE_UNSUPPORTED", message: "Outbound discovery is available for web developers and video editors." } });
  if (value.data.role !== accountRole)
    return res.status(403).json({ error: { code: "OUTBOUND_ROLE_MISMATCH", message: "Searches must match your account’s service type." } });
  const usage = await getUsage(req.user.workspaceId);
  const remaining = usage.data.discoveries?.remaining;
  const requestedCount = remaining == null
    ? value.data.limit
    : Math.min(value.data.limit, remaining);
  if (requestedCount < 1)
    return res.status(429).json({
      error: {
        code: "QUOTA_EXCEEDED",
        message: "Your daily outbound discovery limit has been reached. It resets tomorrow.",
        upgrade: true,
      },
    });
  const quota = await reserveQuota(req, "discoveries", requestedCount);
  if (!quota)
    return res.status(429).json({
      error: {
        code: "QUOTA_EXCEEDED",
        message: "Your daily outbound discovery limit has been reached. It resets tomorrow.",
        upgrade: quota?.planName !== "pro",
      },
    });
  const contactRemaining = usage.data.contactReveals?.remaining;
  const contactCapacity = contactRemaining == null
    ? requestedCount
    : Math.min(requestedCount, contactRemaining);
  const contactQuota = contactCapacity > 0
    ? await reserveQuota(req, "contactReveals", contactCapacity)
    : null;
  const effectiveContactCapacity = contactQuota ? contactCapacity : 0;
  const job = await DiscoveryJobModel.create({
    workspaceId: req.user.workspaceId,
    createdBy: req.user.id,
    query: { ...value.data, limit: requestedCount },
    provider: process.env.BUSINESS_DISCOVERY_PROVIDER_NAME || "not-configured",
  });
  setImmediate(() => runDiscovery(job, quota.reservation._id, contactQuota?.reservation?._id, effectiveContactCapacity));
  res.status(202).json({
    data: {
      jobId: id(job._id),
      status: job.status,
      providerConfigured: Boolean(
        process.env.AGENT_REACH_COMMAND
      ),
    },
  });
}
export async function getDiscoveryJob(req, res) {
  const job = await DiscoveryJobModel.findOne({
    _id: req.params.id,
    workspaceId: req.user.workspaceId,
  }).lean();
  if (!job) return res.status(404).json({ error: { code: "JOB_NOT_FOUND" } });
  res.json({ data: job });
}
export async function listBusinesses(req, res) {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
  const filter = { workspaceId: req.user.workspaceId };
  if (req.query.jobId) {
    if (!/^[a-f\d]{24}$/i.test(req.query.jobId)) return res.status(400).json({ error: { code: "INVALID_JOB_ID" } });
    filter.jobId = req.query.jobId;
  }
  const statuses = ["new", "reviewed", "contacted", "replied", "qualified", "not-fit", "saved"];
  const conditions = [];
  const contact = String(req.query.contact || 'all');
  if (contact === 'email') conditions.push({ 'publicContact.email': { $exists: true, $nin: ['', null] } });
  if (contact === 'phone') conditions.push({ 'publicContact.phone': { $exists: true, $nin: ['', null] } });
  if (contact === 'form') conditions.push({ 'publicContact.contactFormUrl': { $exists: true, $nin: ['', null] } });
  if (contact === 'none') conditions.push({ $and: ['email', 'phone', 'contactFormUrl'].map(key => ({ $or: [{ [`publicContact.${key}`]: { $exists: false } }, { [`publicContact.${key}`]: { $in: ['', null] } }] })) });
  if (req.query.status && statuses.includes(String(req.query.status))) {
    conditions.push(req.query.status === "new"
      ? { $or: [{ prospectingStatus: "new" }, { prospectingStatus: { $exists: false } }] }
      : { prospectingStatus: req.query.status });
  }
  const search = String(req.query.q || "").trim().slice(0, 100);
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    conditions.push({ $or: ["name", "category", "location", "address", "websiteUrl"].map((key) => ({ [key]: { $regex: escaped, $options: "i" } })) });
  }
  if (conditions.length) filter.$and = conditions;
  const [items, total, groupedStatuses, followUpsDue] = await Promise.all([
    DiscoveredBusinessModel.find(filter)
      .sort({ createdAt: -1, opportunityScore: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    DiscoveredBusinessModel.countDocuments(filter),
    DiscoveredBusinessModel.aggregate([
      { $match: { workspaceId: req.user.workspaceId } },
      { $group: { _id: { $ifNull: ["$prospectingStatus", "new"] }, count: { $sum: 1 } } },
    ]),
    DiscoveredBusinessModel.countDocuments({
      workspaceId: req.user.workspaceId,
      nextFollowUpAt: { $lte: new Date() },
      prospectingStatus: { $nin: ["not-fit", "saved"] },
    }),
  ]);
  const statusCounts = Object.fromEntries(groupedStatuses.map((item) => [item._id, item.count]));
  res.json({
    data: items.map((item) => {
      if (item.contactRevealed) return item;
      const { email, phone, emailSourceUrl, phoneSourceUrl, ...publicContact } = item.publicContact || {};
      return { ...item, publicContact };
    }),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    statusCounts: { new: statusCounts.new || 0, reviewed: statusCounts.reviewed || 0, contacted: statusCounts.contacted || 0, replied: statusCounts.replied || 0, qualified: statusCounts.qualified || 0, notFit: statusCounts["not-fit"] || 0, saved: statusCounts.saved || 0, followUpsDue },
  });
}
export async function updateProspecting(req, res) {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(400).json({ error: { code: "INVALID_BUSINESS_ID" } });
  const value = prospectingUpdateSchema.safeParse(req.body);
  if (!value.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", details: value.error.flatten() } });
  const update = {};
  if (value.data.status) {
    update.prospectingStatus = value.data.status;
    if (["contacted", "replied"].includes(value.data.status)) update.lastOutreachAt = new Date();
  }
  if (value.data.nextFollowUpAt !== undefined) update.nextFollowUpAt = value.data.nextFollowUpAt;
  if (value.data.note !== undefined) update.prospectingNote = value.data.note;
  const business = await DiscoveredBusinessModel.findOneAndUpdate(
    { _id: req.params.id, workspaceId: req.user.workspaceId },
    { $set: update },
    { new: true, runValidators: true },
  ).lean();
  if (!business) return res.status(404).json({ error: { code: "BUSINESS_NOT_FOUND" } });
  await audit(req, "discovery.prospecting_update", "discovered_business", String(business._id), { status: business.prospectingStatus });
  res.json({ data: business });
}
export async function refreshBusinessContact(req, res) {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(400).json({ error: { code: "INVALID_BUSINESS_ID" } });
  const business = await DiscoveredBusinessModel.findOne({
    _id: req.params.id,
    workspaceId: req.user.workspaceId,
  }).lean();
  if (!business) return res.status(404).json({ error: { code: "BUSINESS_NOT_FOUND" } });
  if (!isBusinessWebsite(business.websiteUrl)) return res.status(400).json({ error: { code: "BUSINESS_WEBSITE_REQUIRED", message: "This result is not a standalone public business website." } });
  const found = await findPublicContact(business.websiteUrl);
  const publicContact = { ...business.publicContact, ...found };
  await DiscoveredBusinessModel.updateOne({ _id: business._id, workspaceId: req.user.workspaceId }, { $set: { publicContact } });
  res.json({ data: { publicContact } });
}
async function runAudit(auditRecord, reservationId) {
  await WebsiteAuditModel.updateOne(
    { _id: auditRecord._id },
    { $set: { status: "running", startedAt: new Date() } },
  );
  try {
    const result = await auditWebsite(auditRecord.url);
    await WebsiteAuditModel.updateOne(
      { _id: auditRecord._id },
      { $set: { ...result, status: "completed", completedAt: new Date() } },
    );
    await DiscoveredBusinessModel.updateOne(
      { _id: auditRecord.businessId },
      {
        $set: {
          auditStatus: "completed",
          opportunityScore: Math.min(
            100,
            Math.round(
              (result.findings.length ? 55 : 30) +
                result.findings.filter((finding) => finding.severity === "high")
                  .length *
                  15,
            ),
          ),
          scoreReason: result.findings.length
            ? "Score is based on verified website findings and service relevance; it does not indicate buying intent."
            : "No verified issues were found in the checks completed.",
        },
      },
    );
    await confirmQuota(reservationId);
  } catch (error) {
    await WebsiteAuditModel.updateOne(
      { _id: auditRecord._id },
      {
        $set: {
          status: "failed",
          errorCode: error.code || "AUDIT_FAILED",
          errorMessage: error.message,
          completedAt: new Date(),
        },
      },
    );
    await DiscoveredBusinessModel.updateOne(
      { _id: auditRecord.businessId },
      { $set: { auditStatus: "failed" } },
    );
    await releaseQuota(reservationId);
  }
}
export async function startAudit(req, res) {
  if (!/^[a-f\d]{24}$/i.test(req.params.id))
    return res.status(400).json({ error: { code: "INVALID_BUSINESS_ID" } });
  const business = await DiscoveredBusinessModel.findOne({
    _id: req.params.id,
    workspaceId: req.user.workspaceId,
  }).lean();
  if (!business?.websiteUrl)
    return res.status(400).json({
      error: {
        code: "WEBSITE_REQUIRED",
        message: "This business does not have a verified website URL.",
      },
    });
  const quota = await reserveQuota(req, "audits", 1);
  if (!quota)
    return res.status(429).json({
      error: {
        code: "QUOTA_EXCEEDED",
        message: "Your website audit limit has been reached.",
        upgrade: true,
      },
    });
  const auditRecord = await WebsiteAuditModel.create({
    workspaceId: req.user.workspaceId,
    businessId: business._id,
    url: business.websiteUrl,
  });
  await DiscoveredBusinessModel.updateOne(
    { _id: business._id },
    { $set: { auditStatus: "queued" } },
  );
  setImmediate(() => runAudit(auditRecord, quota.reservation._id));
  res.status(202).json({
    data: { auditId: id(auditRecord._id), status: auditRecord.status },
  });
}
export async function getAudit(req, res) {
  const item = await WebsiteAuditModel.findOne({
    _id: req.params.id,
    workspaceId: req.user.workspaceId,
  }).lean();
  if (!item)
    return res.status(404).json({ error: { code: "AUDIT_NOT_FOUND" } });
  res.json({ data: item });
}
export async function getLatestAudit(req, res) {
  const business = await DiscoveredBusinessModel.findOne({ _id: req.params.id, workspaceId: req.user.workspaceId }).lean();
  if (!business) return res.status(404).json({ error: { code: "BUSINESS_NOT_FOUND" } });
  const item = await WebsiteAuditModel.findOne({ businessId: business._id, workspaceId: req.user.workspaceId }).sort({ createdAt: -1 }).lean();
  if (!item) return res.status(404).json({ error: { code: "AUDIT_NOT_FOUND" } });
  res.json({ data: item });
}
export async function saveBusiness(req, res) {
  const business = await DiscoveredBusinessModel.findOne({
    _id: req.params.id,
    workspaceId: req.user.workspaceId,
  }).lean();
  if (!business)
    return res.status(404).json({ error: { code: "BUSINESS_NOT_FOUND" } });
  if (business.role !== req.user.serviceRole)
    return res.status(403).json({ error: { code: "OUTBOUND_ROLE_MISMATCH", message: "This prospect belongs to a different service workflow." } });
  const safeContact = business.contactRevealed
    ? business.publicContact || {}
    : Object.fromEntries(Object.entries(business.publicContact || {}).filter(([key]) => !['email', 'phone', 'emailSourceUrl', 'phoneSourceUrl'].includes(key)));
  if (business.crmLeadId) {
    await DiscoveredBusinessModel.updateOne({ _id: business._id, workspaceId: req.user.workspaceId }, { $set: { prospectingStatus: "saved" } });
    return res.json({
      data: { leadId: id(business.crmLeadId), alreadySaved: true },
    });
  }
  const existing = await LeadModel.findOne({
    workspaceId: req.user.workspaceId,
    $or: [{ website: business.websiteUrl }, { company: business.name }],
  }).lean();
  if (existing) {
    await DiscoveredBusinessModel.updateOne(
      { _id: business._id },
      { $set: { crmLeadId: existing._id, prospectingStatus: "saved" } },
    );
    return res.json({ data: { leadId: id(existing._id), alreadySaved: true } });
  }
  const lead = await LeadModel.create({
    workspaceId: req.user.workspaceId,
    name: business.publicContact?.name || business.name,
    company: business.name,
    email: safeContact.email,
    phone: safeContact.phone,
    website: business.websiteUrl,
    source: `business-discovery:${business.provider}`,
    outboundStatus: 'saved',
    service: business.suggestedService || "Website improvements",
    qualificationScore: business.opportunityScore || 0,
    notes: [business.scoreReason, safeContact.emailSourceUrl && `Email source: ${safeContact.emailSourceUrl}`, safeContact.phoneSourceUrl && `Phone source: ${safeContact.phoneSourceUrl}`, safeContact.contactFormUrl && `Contact form: ${safeContact.contactFormUrl}`].filter(Boolean).join('\n'),
    customFields: { outboundContact: safeContact },
    nextAction: business.nextFollowUpAt ? "Follow up with this prospect" : "Qualify this prospect",
    nextActionAt: business.nextFollowUpAt,
  });
  await DiscoveredBusinessModel.updateOne(
    { _id: business._id },
    { $set: { crmLeadId: lead._id, prospectingStatus: "saved" } },
  );
  await audit(req, "discovery.save_to_crm", "lead", lead.id, {
    businessId: id(business._id),
  });
  res.status(201).json({ data: { leadId: id(lead._id), alreadySaved: false } });
}
export async function generateOutreach(req, res) {
  const value = outreachSchema.safeParse(req.body);
  if (!value.success)
    return res.status(400).json({ error: { code: "VALIDATION_ERROR" } });
  const business = await DiscoveredBusinessModel.findOne({
    _id: req.params.id,
    workspaceId: req.user.workspaceId,
  }).lean();
  if (!business)
    return res.status(404).json({ error: { code: "BUSINESS_NOT_FOUND" } });
  if (business.role !== req.user.serviceRole)
    return res.status(403).json({ error: { code: "OUTBOUND_ROLE_MISMATCH", message: "This prospect belongs to a different service workflow." } });
  const latestAudit = await WebsiteAuditModel.findOne({
    businessId: business._id,
    workspaceId: req.user.workspaceId,
    status: "completed",
  })
    .sort({ createdAt: -1 })
    .lean();
  // A website audit is useful evidence, but it must not block the first
  // session. The draft can be based on public profile signals and the user
  // can still open an audit separately before sending anything.
  const quota = await reserveQuota(req, "outreach", 1);
  if (!quota)
    return res
      .status(429)
      .json({
        error: {
          code: "QUOTA_EXCEEDED",
          message: "Your outreach draft limit has been reached.",
          upgrade: true,
        },
      });
  const evidence = latestAudit?.findings
    .slice(0, 3)
    .map(
      (finding) =>
        `${finding.title}: ${finding.evidence} (${finding.affectedUrl})`,
    ) || [];
  const language = value.data.language === "telugu" ? "natural Telugu script" : value.data.language === "tenglish" ? "Tenglish, Telugu written in English letters with simple English mixed in" : "clear English";
  const context = {
    business: business.name,
    category: business.category,
    location: business.location || business.address,
    website: business.websiteUrl,
    role: business.role,
    proposedService: business.suggestedService,
    publicSignals: business.opportunitySignals || [],
    verifiedWebsiteFindings: evidence,
    messageType: value.data.kind,
  };
  let content;
  let provider = "evidence-template";
  if (aiConfig().key) {
    try {
      const generated = await chatCompletion({
      messages: [
        { role: "system", content: `Write a concise, personal first-contact message for an independent ${business.role === "video-editor" ? "video editor" : "web developer"}. Use ${language}. Tone: ${value.data.tone}. Use only the supplied public facts and verified findings; never invent activity, problems, contact history, or buying intent. Respect the requested message type. Include a clear, low-pressure next step. Additional instruction: ${value.data.instruction || "None"}. Return only the message.` },
        { role: "user", content: JSON.stringify(context) },
      ], temperature: 0.45, max_tokens: 450,
      });
      content = generated.data.choices?.[0]?.message?.content?.trim();
      provider = generated.provider;
    } catch {
      content = "";
    }
  }
  if (!content) {
    const evidenceLine = evidence[0] || (business.opportunitySignals || [])[0] || "I came across your public business profile";
    const isVideo = business.role === "video-editor";
    const service = business.suggestedService || (isVideo ? "video editing" : "website improvements");
    if (isVideo && value.data.language === "telugu") {
      content = `నమస్కారం ${business.name}, నేను ${service} పనులు చేస్తాను. మీ కంటెంట్‌కు ఎడిటింగ్ సహాయం అవసరమైతే మాట్లాడుకుందాం. కొన్ని నమూనాలు పంపనా?`;
    } else if (isVideo && value.data.language === "tenglish") {
      content = `Hi ${business.name}, nenu ${service} chestanu. Mee content ki editing support kavali ante matladukundam. Konni samples share cheyyana?`;
    } else if (isVideo) {
      content = `Hi ${business.name}, I help with ${service}. If editing support would be useful for your content, I’d be happy to share a few samples. Would you be open to that?`;
    } else if (value.data.language === "telugu") {
      content = `నమస్కారం, ${business.name} వారి వెబ్‌సైట్‌ను పరిశీలించాను. ${evidenceLine}. నేను ${service} పనుల్లో సహాయం చేస్తాను. మీకు ఉపయోగపడితే కొన్ని సూచనలు పంపించనా?`;
    } else if (value.data.language === "tenglish") {
      content = `Hi, ${business.name} website chusanu. ${evidenceLine}. Nenu ${service} lo help chestanu. Meeku useful aithe, konni ideas share cheyyana?`;
    } else {
      content = `Hi, I came across ${business.name}. ${evidenceLine}. I help with ${service}. Would it be useful if I shared a couple of ideas?`;
    }
  }
  const draft = await OutreachDraftModel.create({
    workspaceId: req.user.workspaceId,
    businessId: business._id,
    leadId: business.crmLeadId,
    kind: value.data.kind,
    content,
    evidence,
    provider,
  });
  await confirmQuota(quota.reservation._id);
  res.status(201).json({ data: draft });
}
export async function usage(req, res) {
  res.json({ data: await getUsage(req.user.workspaceId) });
}
