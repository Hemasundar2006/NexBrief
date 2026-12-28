import { Router } from "express";
import { adminInternships } from "./internships.js";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { WorkspaceModel, UserModel, AuditModel } from "../models/index.js";
import { asyncHandler } from "../middleware/errors.js";
import { audit } from "../services/auditService.js";
import { listAdminBilling } from "../controllers/paytmController.js";
import {integrationStatus} from '../services/journeyService.js';
import {sendManualProAccessEmail, sendOutboundOnboardingEmail} from '../services/smtpService.js';
import {PlatformAnnouncement} from '../models/platformAnnouncement.js';
import {getUsage} from '../services/quotaService.js';
import {MailJob,CaptureForm,ServiceTemplate,FollowSequence} from '../models/journey.js';
import {
  getPlatformSettings,
  updatePlatformSettings,
} from "../services/platformSettingsService.js";

const router = Router();
router.use(requireAuth, (req, res, next) => req.user.platformOwner
  ? next()
  : res.status(403).json({error:{code:"PLATFORM_OWNER_REQUIRED",message:"Platform account access is required."}}));

router.use("/internships", adminInternships);
router.get("/settings", asyncHandler(async (_req, res) => {
  const settings = await getPlatformSettings();
  res.json({ data: settings });
}));
router.get('/integrations',asyncHandler(async(_req,res)=>{
 const [forms,templates,sequences,mail]=await Promise.all([CaptureForm.countDocuments({enabled:true}),ServiceTemplate.countDocuments(),FollowSequence.countDocuments(),MailJob.aggregate([{$group:{_id:'$status',count:{$sum:1}}}])]);
 res.json({data:{status:integrationStatus(),usage:{enabledForms:forms,serviceTemplates:templates,followUpSequences:sequences,emailStatuses:Object.fromEntries(mail.map(row=>[row._id,row.count]))}}});
}));

router.patch("/settings", asyncHandler(async (req, res) => {
  const schema = z.object({
    maintenanceMode: z.boolean().optional(),
    pauseRegistrations: z.boolean().optional(),
    maintenanceNotice: z.string().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: { code: "VALIDATION_ERROR", details: parsed.error.flatten() } });
  }
  const updated = await updatePlatformSettings(parsed.data, req);
  res.json({ data: updated });
}));

router.get("/activity", asyncHandler(async (_req, res) => {
  const activities = await AuditModel.find({
    action: { $regex: /^platform\./ }
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  res.json({ data: activities });
}));

router.get("/overview", asyncHandler(async (_req, res) => {
  const workspaces = await WorkspaceModel.find({}).select("name ownerId profession plan billingStatus createdAt").sort({createdAt:-1}).lean();
  const members = await UserModel.find({platformOwner:{$ne:true},deletedAt:null}).select("name email workspaceId accessRole serviceRole status lastLoginAt createdAt").sort({createdAt:-1}).lean();
  const workspaceById = new Map(workspaces.map(workspace=>[String(workspace._id),workspace]));
  const data = members.map(member=>{
    const workspace=workspaceById.get(String(member.workspaceId));
    return {id:String(member._id),name:member.name,email:member.email,status:member.status,role:member.accessRole||member.serviceRole||"custom-service",serviceRole:member.serviceRole||"custom-service",lastLoginAt:member.lastLoginAt,createdAt:member.createdAt,workspace:workspace?{id:String(workspace._id),name:workspace.name,profession:workspace.profession,plan:workspace.plan||"free",billingStatus:workspace.billingStatus||"trial"}:null};
  });
  const usage = await Promise.all(data.map(async item => ({ memberId: item.id, ...(await getUsage(item.workspace?.id || item.workspaceId)) })));
  const usageByMember = new Map(usage.map(item => [item.memberId, item]));
  res.json({data:data.map(item => ({...item, usage: usageByMember.get(item.id) || null})),summary:{members:data.length,active:data.filter(item=>item.status==="active").length,webDevelopers:data.filter(item=>item.serviceRole==="web-developer").length,videoEditors:data.filter(item=>item.serviceRole==="video-editor").length}});
}));
router.get("/billing/transactions", asyncHandler(listAdminBilling));

router.patch("/members/:id", asyncHandler(async (req, res) => {
  const value=z.object({status:z.enum(["active","suspended"])}).safeParse(req.body);
  if(!value.success)return res.status(400).json({error:{code:"VALIDATION_ERROR"}});
  const member=await UserModel.findOneAndUpdate({_id:req.params.id,platformOwner:{$ne:true},deletedAt:null},{$set:{status:value.data.status}},{new:true}).select("name email status accessRole serviceRole lastLoginAt createdAt").lean();
  if(!member)return res.status(404).json({error:{code:"MEMBER_NOT_FOUND"}});
  await audit(req, "platform.member.update", "member", String(member._id), {
    status: value.data.status,
    email: member.email,
  }).catch(() => {});
  res.json({data:{id:String(member._id),name:member.name,email:member.email,status:member.status,role:member.accessRole,serviceRole:member.serviceRole,lastLoginAt:member.lastLoginAt,createdAt:member.createdAt}});
}));

router.get('/members',asyncHandler(async(_req,res)=>{const rows=await UserModel.find({platformOwner:{$ne:true},deletedAt:null}).select('name email workspaceId accessRole serviceRole status lastLoginAt createdAt').sort({createdAt:-1}).lean();const workspaces=await WorkspaceModel.find({_id:{$in:rows.map(row=>row.workspaceId)}}).select('name plan billingStatus subscriptionStatus expiresAt').lean();const map=new Map(workspaces.map(row=>[String(row._id),row]));res.json({data:rows.map(row=>({...row,id:String(row._id),workspace:map.get(String(row.workspaceId))||null}))});}));
router.post('/campaigns/outbound-onboarding', asyncHandler(async (req, res) => {
  const users = await UserModel.find({
    platformOwner: { $ne: true },
    deletedAt: null,
    status: 'active',
    email: { $exists: true, $ne: '' },
    outboundOnboardingEmailSentAt: { $exists: false },
  }).select('name email workspaceId').lean();
  const workspaceIds = [...new Set(users.map(user => String(user.workspaceId)).filter(Boolean))];
  const workspaces = await WorkspaceModel.find({ _id: { $in: workspaceIds } }).select('_id plan').lean();
  const planByWorkspace = new Map(workspaces.map(workspace => [String(workspace._id), workspace.plan || 'free']));
  const summary = { eligible: 0, sent: 0, skippedUsedOutbound: 0, skippedClaimed: 0, failed: 0 };
  for (const user of users) {
    const plan = planByWorkspace.get(String(user.workspaceId)) || 'free';
    const usage = await getUsage(user.workspaceId);
    if (Number(usage.data?.discoveries?.used || 0) > 0) {
      summary.skippedUsedOutbound += 1;
      continue;
    }
    summary.eligible += 1;
    const claimed = await UserModel.findOneAndUpdate(
      { _id: user._id, outboundOnboardingEmailSentAt: { $exists: false } },
      { $set: { outboundOnboardingEmailSentAt: new Date() } },
      { new: true },
    ).select('_id').lean();
    if (!claimed) {
      summary.skippedClaimed += 1;
      continue;
    }
    try {
      await sendOutboundOnboardingEmail({ to: user.email, name: user.name, plan });
      summary.sent += 1;
    } catch (error) {
      summary.failed += 1;
      await UserModel.updateOne({ _id: user._id }, { $unset: { outboundOnboardingEmailSentAt: 1 } });
      console.error('[outbound-onboarding-email] delivery failed', { code: error?.code || 'EMAIL_ERROR', recipient: user.email });
    }
  }
  await audit(req, 'platform.campaign.outbound_onboarding', 'campaign', 'outbound-onboarding', summary).catch(() => {});
  res.json({ data: summary, message: 'The one-time Outbound onboarding campaign has finished.' });
}));
router.patch('/members/:id/pro',asyncHandler(async(req,res)=>{const parsed=z.object({days:z.number().int().min(1).max(90).default(14)}).safeParse(req.body||{});if(!parsed.success)return res.status(400).json({error:{code:'VALIDATION_ERROR'}});const member=await UserModel.findOne({_id:req.params.id,platformOwner:{$ne:true},deletedAt:null}).lean();if(!member)return res.status(404).json({error:{code:'MEMBER_NOT_FOUND'}});const current=await WorkspaceModel.findById(member.workspaceId).select('plan subscriptionStatus expiresAt').lean();if(!current)return res.status(404).json({error:{code:'WORKSPACE_NOT_FOUND'}});if(['pro','plus'].includes(current.plan)&&current.subscriptionStatus!=='ADMIN_GRANT'&&(!current.expiresAt||new Date(current.expiresAt)>new Date()))return res.status(409).json({error:{code:'PLAN_ALREADY_ACTIVE',message:'This member already has an active paid plan.'}});if(current.subscriptionStatus==='ADMIN_GRANT'&&current.expiresAt&&new Date(current.expiresAt)>new Date())return res.status(409).json({error:{code:'PRO_GRANT_ACTIVE',message:'This member already has Pro access. Revoke it before granting again.'}});const expiresAt=new Date(Date.now()+parsed.data.days*86400000);const workspace=await WorkspaceModel.findOneAndUpdate({_id:member.workspaceId,plan:current.plan,subscriptionStatus:current.subscriptionStatus},{$set:{plan:'pro',billingStatus:'active',subscriptionStatus:'ADMIN_GRANT',expiresAt,autoRenew:false}},{new:true}).lean();if(!workspace)return res.status(409).json({error:{code:'PLAN_CHANGED',message:'The plan changed. Refresh the page and try again.'}});await audit(req,'platform.member.pro_grant','member',String(member._id),{email:member.email,days:parsed.data.days,expiresAt}).catch(()=>{});await PlatformAnnouncement.create({kind:"notification",title:"Pro access granted",message:`You have ${parsed.data.days} days of Pro access. Open Billing to see your plan.`,audience:"user",userId:member._id,expiresAt,createdBy:req.user.id}).catch(()=>{});let emailSent=false;try{await sendManualProAccessEmail({to:member.email,name:member.name,expiresAt});emailSent=true;}catch{}res.json({data:{memberId:String(member._id),plan:workspace.plan,expiresAt},emailSent});}));
router.delete('/members/:id/pro',asyncHandler(async(req,res)=>{const member=await UserModel.findOne({_id:req.params.id,platformOwner:{$ne:true},deletedAt:null}).lean();if(!member)return res.status(404).json({error:{code:'MEMBER_NOT_FOUND'}});const workspace=await WorkspaceModel.findOneAndUpdate({_id:member.workspaceId,plan:'pro',subscriptionStatus:'ADMIN_GRANT'},{$set:{plan:'free',billingStatus:'trial',subscriptionStatus:'ADMIN_REVOKED',autoRenew:false},$unset:{expiresAt:1}},{new:true}).lean();if(!workspace)return res.status(409).json({error:{code:'NO_ADMIN_GRANT',message:'No admin-granted Pro access is active for this member.'}});await audit(req,'platform.member.pro_revoke','member',String(member._id),{email:member.email}).catch(()=>{});res.json({data:{memberId:String(member._id),plan:'free',revoked:true}});}));

export default router;
