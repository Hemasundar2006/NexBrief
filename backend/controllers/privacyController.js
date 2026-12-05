import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createReadStream, createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { Archiver } from "archiver";
import {
  ActivityModel,
  ConsentModel,
  DraftModel,
  LeadModel,
  ProposalModel,
  UserModel,
  WorkspaceModel,
} from "../models/index.js";
import { hashPassword, verifyPassword } from "../middleware/auth.js";
import { audit } from "../services/auditService.js";
import {journeyModels} from '../models/journey.js';
import { ServiceTemplate, CaptureForm, ClientProfile, Project, ClientPortal, Invoice, Review } from '../models/journey.js';
export async function consents(req, res) {
  res.json({
    data: await ConsentModel.find({ userId: req.user.id })
      .sort({ recordedAt: -1 })
      .lean(),
  });
}
export async function setConsent(req, res) {
  const purpose = z
      .enum(["ai-processing", "marketing"])
      .safeParse(req.params.purpose),
    body = z.object({ granted: z.boolean() }).safeParse(req.body);
  if (!purpose.success || !body.success)
    return res.status(400).json({ error: { code: "VALIDATION_ERROR" } });
  const data = await ConsentModel.create({
    userId: req.user.id,
    workspaceId: req.user.workspaceId,
    purpose: purpose.data,
    granted: body.data.granted,
    policyVersion: process.env.PRIVACY_POLICY_VERSION || "2026-01",
  });
  await audit(req, "privacy.consent", "consent", String(data._id));
  res.json({ data });
}
function toCSV(data, fields) {
  if (!data.length) return fields.join(',') + '\n';
  const header = fields.join(',');
  const rows = data.map(item =>
    fields.map(field => {
      const value = item[field];
      if (value === null || value === undefined) return '';
      const str = String(value).replace(/"/g, '""');
      return str.includes(',') || str.includes('"') || str.includes('\n') ? `"${str}"` : str;
    }).join(',')
  );
  return header + '\n' + rows.join('\n');
}

function flattenCustomFields(doc, prefix = 'customFields') {
  if (!doc[prefix] || typeof doc[prefix] !== 'object') return {};
  const flat = {};
  for (const [key, value] of Object.entries(doc[prefix])) {
    flat[`${prefix}.${key}`] = Array.isArray(value) ? value.join('; ') : String(value);
  }
  return flat;
}

export async function exportData(req, res) {
  const w = req.user.workspaceId;

  // Fetch all data in parallel
  const [
    user,
    workspace,
    leads,
    activities,
    drafts,
    proposals,
    consentHistory,
    serviceTemplates,
    captureForms,
    clientProfiles,
    projects,
    clientPortals,
    invoices,
    reviews,
  ] = await Promise.all([
    UserModel.findById(req.user.id).select("-passwordHash").lean(),
    WorkspaceModel.findById(w).lean(),
    LeadModel.find({ workspaceId: w }).lean(),
    ActivityModel.find({ workspaceId: w }).lean(),
    DraftModel.find({ workspaceId: w }).lean(),
    ProposalModel.find({ workspaceId: w }).lean(),
    ConsentModel.find({ workspaceId: w }).lean(),
    ServiceTemplate.find({ workspaceId: w }).lean(),
    CaptureForm.find({ workspaceId: w }).lean(),
    ClientProfile.find({ workspaceId: w }).lean(),
    Project.find({ workspaceId: w }).lean(),
    ClientPortal.find({ workspaceId: w }).lean(),
    Invoice.find({ workspaceId: w }).lean(),
    Review.find({ workspaceId: w }).lean(),
  ]);

  await audit(req, "privacy.export");

  // Create ZIP archive
  const archive = new Archiver('zip', { zlib: { level: 9 } });

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="nexbrief-export-${new Date().toISOString().split('T')[0]}.zip"`);

  archive.pipe(res);

  // Add CSV files
  archive.append(toCSV([user], ['id', 'name', 'email', 'role', 'serviceRole', 'status', 'createdAt', 'updatedAt']), { name: 'user.csv' });
  archive.append(toCSV([workspace], ['id', 'name', 'profession', 'currency', 'plan', 'billingStatus', 'createdAt', 'updatedAt']), { name: 'workspace.csv' });

  // Leads with flattened customFields
  const leadsFlat = leads.map(l => ({ ...l, ...flattenCustomFields(l) }));
  const leadFields = [...new Set(leadsFlat.flatMap(l => Object.keys(l)))];
  archive.append(toCSV(leadsFlat, leadFields), { name: 'leads.csv' });

  archive.append(toCSV(activities, ['id', 'workspaceId', 'leadId', 'actorId', 'type', 'summary', 'createdAt']), { name: 'activities.csv' });
  archive.append(toCSV(drafts, ['id', 'workspaceId', 'leadId', 'kind', 'content', 'provider', 'status', 'createdAt']), { name: 'drafts.csv' });
  archive.append(toCSV(proposals, ['id', 'workspaceId', 'leadId', 'title', 'summary', 'amount', 'currency', 'deposit', 'status', 'timeline', 'paymentStatus', 'revisions', 'createdAt', 'updatedAt', 'sentAt', 'acceptedAt']), { name: 'proposals.csv' });
  archive.append(toCSV(consentHistory, ['id', 'userId', 'workspaceId', 'purpose', 'granted', 'policyVersion', 'source', 'recordedAt']), { name: 'consents.csv' });

  // Journey models
  archive.append(toCSV(serviceTemplates, ['id', 'workspaceId', 'name', 'profession', 'description', 'amount', 'currency', 'depositPercent', 'timeline', 'revisions', 'billingType', 'active', 'publicVisible', 'createdAt']), { name: 'packages.csv' });
  archive.append(toCSV(captureForms, ['id', 'workspaceId', 'token', 'enabled', 'title', 'description', 'showPackages', 'notify', 'formVersion', 'createdAt']), { name: 'forms.csv' });
  archive.append(toCSV(clientProfiles, ['id', 'workspaceId', 'leadId', 'notes', 'createdAt', 'updatedAt']), { name: 'client_profiles.csv' });

  const projectsFlat = projects.map(p => ({ ...p, ...flattenCustomFields(p, 'customFields') }));
  const projectFields = [...new Set(projectsFlat.flatMap(p => Object.keys(p)))];
  archive.append(toCSV(projectsFlat, projectFields), { name: 'projects.csv' });

  archive.append(toCSV(clientPortals, ['id', 'workspaceId', 'projectId', 'token', 'active', 'createdAt']), { name: 'client_portals.csv' });
  archive.append(toCSV(invoices, ['id', 'workspaceId', 'clientId', 'projectId', 'number', 'subtotal', 'tax', 'total', 'currency', 'status', 'dueDate', 'paidAt', 'createdAt']), { name: 'invoices.csv' });
  archive.append(toCSV(reviews, ['id', 'workspaceId', 'projectId', 'clientId', 'status', 'rating', 'comment', 'submittedAt']), { name: 'reviews.csv' });

  // Add README
  const readme = `NexBrief Data Export
Generated: ${new Date().toISOString()}
Workspace: ${workspace?.name || 'Unknown'}

FILES:
- user.csv: Your account info
- workspace.csv: Workspace settings
- leads.csv: All client leads (incl. custom fields as columns)
- activities.csv: Activity log
- drafts.csv: AI drafts
- proposals.csv: All proposals
- consents.csv: Consent history
- packages.csv: Service packages/templates
- forms.csv: Inquiry forms
- client_profiles.csv: Client notes & projects
- projects.csv: Active projects
- client_portals.csv: Client portal links
- invoices.csv: Invoices
- reviews.csv: Client reviews

IMPORT NOTES:
- CSVs can be imported into Excel, Google Sheets, Notion, Airtable
- Custom fields are flattened as columns (e.g., customFields.budget)
- All dates in ISO 8601 format
- IDs are MongoDB ObjectIds (24-char hex)
`;
  archive.append(readme, { name: 'README.txt' });

  // Add full JSON backup
  const fullJson = {
    exportedAt: new Date().toISOString(),
    user,
    workspace,
    leads,
    activities,
    drafts,
    proposals,
    consents: consentHistory,
    serviceTemplates,
    captureForms,
    clientProfiles,
    projects,
    clientPortals,
    invoices,
    reviews,
  };
  archive.append(JSON.stringify(fullJson, null, 2), { name: 'full-export.json' });

  await archive.finalize();
}
export async function deleteAccount(req, res) {
  const p = z
    .object({
      confirmation: z.literal("DELETE MY ACCOUNT"),
      password: z.string(),
    })
    .safeParse(req.body);
  if (!p.success)
    return res.status(400).json({ error: { code: "CONFIRMATION_REQUIRED" } });
  const user = await UserModel.findById(req.user.id);
  if (!user || !(await verifyPassword(p.data.password, user.passwordHash)))
    return res.status(401).json({ error: { code: "INVALID_CREDENTIALS" } });
  const w = req.user.workspaceId;
  await Promise.all([
    ...journeyModels.map(model=>model.deleteMany({workspaceId:w})),
    LeadModel.deleteMany({ workspaceId: w }),
    ActivityModel.deleteMany({ workspaceId: w }),
    DraftModel.deleteMany({ workspaceId: w }),
    ProposalModel.deleteMany({ workspaceId: w }),
    ConsentModel.deleteMany({ workspaceId: w }),
    WorkspaceModel.deleteOne({ _id: w }),
  ]);
  user.deletedAt = new Date();
  user.email = `deleted+${user._id}@invalid.local`;
  user.name = "Deleted user";
  user.passwordHash = await hashPassword(randomUUID());
  await user.save();
  res.status(204).send();
}
export async function updateWorkspace(req, res) {
  const p = z
    .object({
      name: z.string().min(2).max(120).optional(),
      profession: z
        .enum(["web-developer", "video-editor", "creative"])
        .optional(),
      currency: z.string().length(3).optional(),
      retentionDays: z.number().int().min(30).max(3650).optional(),
    })
    .safeParse(req.body);
  if (!p.success)
    return res.status(400).json({ error: { code: "VALIDATION_ERROR" } });
  res.json({
    data: await WorkspaceModel.findByIdAndUpdate(req.user.workspaceId, p.data, {
      new: true,
      runValidators: true,
    }),
  });
}
