import { Router } from 'express';
import mongoose, { Schema } from 'mongoose';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errors.js';
import { rateLimit } from '../middleware/security.js';
import { LeadModel, ProposalModel, WorkspaceModel, UserModel } from '../models/index.js';
import { effectiveWorkspacePlan, plans } from '../config/plans.js';
import { qualifyInquiry } from '../services/qualificationService.js';
import {CaptureForm as Form,FollowSequence as Sequence,ProposalShare as Share,JourneySettings,ServiceTemplate} from '../models/journey.js';
import {queueMail,integrationStatus} from '../services/journeyService.js';
import {sendClientReviewEmail} from '../services/smtpService.js';

const router=Router();
const wrap=asyncHandler;
const roleServices={
 'web-developer':['Website development','Website redesign','Landing page','Portfolio website','Website refresh','E-commerce website'],
 'video-editor':['Video editing','Short-form video','YouTube editing','Podcast editing','Reels and social clips','Wedding reception highlights','Motion graphics'],
};
const allowedServices = role => role==='video-editor'?null:roleServices[role] || null;
const customAnswer=z.union([z.string().max(2000),z.boolean(),z.array(z.string().max(80)).max(20)]);
const formSlug=()=>randomBytes(5).toString('base64url');
const publicFormQuery=key=>({enabled:true,$or:[{slug:key},{token:key}]});
const input=z.object({name:z.string().trim().min(2).max(120),email:z.string().trim().email().max(254).transform(v=>v.toLowerCase()),phone:z.string().max(40).default(''),deadline:z.string().date().optional().or(z.literal('')),timeSlot:z.enum(['Morning (9:00 AM - 12:00 PM)','Afternoon (12:00 PM - 3:00 PM)','Evening (3:00 PM - 6:00 PM)','Night (6:00 PM - 9:00 PM)']).optional().or(z.literal('')),company:z.string().trim().max(160).default(''),service:z.string().trim().min(2).max(160),packageId:z.string().regex(/^[a-f\d]{24}$/i).optional(),value:z.number().nonnegative().max(10000000),notes:z.string().trim().min(20).max(10000),customFields:z.record(z.string().regex(/^field_[a-z0-9_-]+$/i),customAnswer).default({}),consent:z.literal(true),website:z.string().max(0).optional(),submissionId:z.string().uuid()});
const customField=z.object({id:z.string().regex(/^field_[a-z0-9_-]+$/i).max(80),label:z.string().trim().min(2).max(80),type:z.enum(['text','email','phone','number','date','time','textarea','select','checkbox','url','radio','multiselect']),required:z.boolean().default(false),options:z.array(z.string().trim().min(1).max(80)).max(20).default([])}).superRefine((field,ctx)=>{if(['select','radio','multiselect'].includes(field.type)&&field.options.length<1)ctx.addIssue({code:'custom',message:'Choice fields need at least one option.',path:['options']});if(!['select','radio','multiselect'].includes(field.type)&&field.options.length)ctx.addIssue({code:'custom',message:'Only choice fields can have options.',path:['options']});});
router.get('/public/forms/:token',rateLimit(60),wrap(async(req,res)=>{
 const form=await Form.findOne(publicFormQuery(req.params.token));
 if(!form)return res.status(404).json({error:{message:'This inquiry form is unavailable.'}});
 const workspace=await WorkspaceModel.findById(form.workspaceId).select('name currency profession');
 const permitted=allowedServices(workspace?.profession);
 const packages=workspace?.profession==='video-editor'&&form.showPackages!==false?await ServiceTemplate.find({workspaceId:form.workspaceId,profession:'video-editor',active:true,publicVisible:true}).select('name description amount currency depositPercent timeline availability revisions deliverables includedFeatures featured billingType billingInterval imageUrl terms').sort({featured:-1,createdAt:-1}).lean():[];
 res.json({data:{name:workspace?.name,currency:workspace?.currency||'USD',title:form.title,description:form.description,services:permitted ? form.services.filter(service=>permitted.includes(service)) : form.services,customFields:form.customFields||[],showPackages:form.showPackages===true,packages}});
}));
router.post('/public/forms/:token',rateLimit(5),wrap(async(req,res)=>{
 const parsed=input.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:{message:'Please check the form and consent checkbox.'}});
 const form=await Form.findOne(publicFormQuery(req.params.token));
 if(!form)return res.status(404).json({error:{message:'This inquiry form is unavailable.'}});
 const workspace=await WorkspaceModel.findById(form.workspaceId);
 const owner=workspace&&await UserModel.findOne({_id:workspace.ownerId,status:'active',deletedAt:null});
 if(!owner)return res.status(404).json({error:{message:'This inquiry form is unavailable.'}});
 const p=parsed.data;
 if(p.packageId){if(!form.showPackages||workspace.profession!=='video-editor')return res.status(400).json({error:{message:'Package selection is unavailable.'}});const selected=await ServiceTemplate.findOne({_id:p.packageId,workspaceId:workspace._id,profession:'video-editor',active:true,publicVisible:true}).lean();if(!selected)return res.status(400).json({error:{message:'Choose an available package.'}});p.customFields={...(p.customFields||{}),_package:{id:String(selected._id),name:selected.name,amount:selected.amount,currency:selected.currency}};}
 const configured=form.customFields||[];
 const customFields={};
 for(const field of configured){
  const answer=p.customFields?.[field.id],empty=answer===undefined||answer===null||answer===''||answer===false||(Array.isArray(answer)&&!answer.length);
  if(field.required&&empty)return res.status(400).json({error:{message:`Please complete: ${field.label}.`}});
  if(empty)continue;
  let valid=true;
  if(field.type==='multiselect')valid=Array.isArray(answer)&&answer.every(v=>field.options.includes(v));
  else if(field.type==='checkbox')valid=typeof answer==='boolean';
  else {valid=typeof answer==='string';if(valid&&['select','radio'].includes(field.type))valid=field.options.includes(answer);
   if(valid&&field.type==='email')valid=z.string().email().safeParse(answer).success;
   if(valid&&field.type==='url'){try{valid=['http:','https:'].includes(new URL(answer).protocol);}catch{valid=false;}}
   if(valid&&field.type==='number')valid=Number.isFinite(Number(answer));
   if(valid&&field.type==='date')valid=z.string().date().safeParse(answer).success;
   if(valid&&field.type==='time')valid=/^([01]\d|2[0-3]):[0-5]\d$/.test(answer);
  }
  if(!valid)return res.status(400).json({error:{message:`Check your answer for ${field.label}.`}});
  customFields[field.id]=answer;
 }
 const qualification=qualifyInquiry({...p,customFields});
 if(!form.services.includes(p.service) || (allowedServices(workspace.profession) && !allowedServices(workspace.profession).includes(p.service)))return res.status(400).json({error:{message:'Choose an available service.'}});
 let lead;
 await mongoose.connection.transaction(async session=>{
  await WorkspaceModel.updateOne({_id:workspace._id},{$set:{updatedAt:new Date()}},{session});
  lead=await LeadModel.findOne({workspaceId:workspace._id,captureId:p.submissionId}).session(session);if(lead)return;
  const count=await LeadModel.countDocuments({workspaceId:workspace._id,archivedAt:null}).session(session);
  if(count>=(plans[effectiveWorkspacePlan(workspace)]||plans.free).storedLeads)throw Object.assign(new Error('This form cannot accept more inquiries right now.'),{status:409});
  [lead]=await LeadModel.create([{workspaceId:workspace._id,captureId:p.submissionId,name:p.name,email:p.email,phone:p.phone,deadline:p.deadline||undefined,timeSlot:p.timeSlot||undefined,company:p.company||p.name,service:p.service,value:p.value,currency:workspace.currency,notes:p.notes,customFields:{...customFields,...(p.customFields?._package?{selectedPackage:p.customFields._package}:{})},contactConsentAt:new Date(),source:'Public inquiry form',qualification,qualificationScore:qualification.score,interest:qualification.interest,nextAction:qualification.nextAction,nextActionAt:new Date()}],{session});
 });
 if(form.notify)await queueMail({workspaceId:workspace._id,key:`inquiry-${lead._id}`,to:owner.email,subject:'A new inquiry arrived in NexBrief',text:'A client submitted your inquiry form. Open your workspace to review it.',dueAt:new Date()});
 res.status(201).json({data:{received:true}});
}));
router.get('/public/proposals/:token',rateLimit(60),wrap(async(req,res)=>{
 const share=await Share.findOne({token:req.params.token,expiresAt:{$gt:new Date()}});
 if(!share)return res.status(404).json({error:{message:'Proposal link expired or unavailable.'}});
 const p=await ProposalModel.findOne({_id:share.proposalId,workspaceId:share.workspaceId});
 if(!p)return res.sendStatus(404);
 if(p.status==='Sent'){p.status='Viewed';p.activity=[...(p.activity||[]),{type:'viewed',actor:'client'}];await p.save();}
 const settings=await JourneySettings.findOne({workspaceId:share.workspaceId});
 res.json({data:{...(share.snapshot||{title:p.title,summary:p.summary,deliverables:p.deliverables,amount:p.amount,currency:p.currency,deposit:p.deposit,timeline:p.timeline,terms:p.terms,revisions:p.revisions}),status:p.status,paymentStatus:p.paymentStatus,decision:share.decision,expiresAt:p.validUntil||share.expiresAt,brandLogoUrl:p.brandLogoUrl,brandColor:p.brandColor,accentColor:p.accentColor,customFields:p.customFields||[],activity:p.activity||[],paymentInstructions:settings?.paymentInstructions||'',checkoutReady:Boolean(settings?.paytmMid&&integrationStatus().paymentEncryption&&p.currency==='INR')}});
}));
router.post('/public/proposals/:token',rateLimit(10),wrap(async(req,res)=>{
 const p=z.object({decision:z.enum(['Accepted','Changes requested','Declined']),name:z.string().trim().min(2).max(120),consent:z.literal(true)}).safeParse(req.body);
 if(!p.success)return res.status(400).json({error:{message:'Enter your name and confirm your decision.'}});
 await mongoose.connection.transaction(async session=>{
 const share=await Share.findOneAndUpdate({token:req.params.token,expiresAt:{$gt:new Date()},decision:'pending'},{$set:{decision:p.data.decision,respondent:p.data.name,respondedAt:new Date()}},{new:true,session});
 if(!share)throw Object.assign(new Error('This proposal has expired or already received a response.'),{status:409});
 const event=p.data.decision==='Changes requested'?'changes-requested':p.data.decision.toLowerCase();const updated=await ProposalModel.updateOne({_id:share.proposalId,workspaceId:share.workspaceId},{$set:{status:p.data.decision,...(p.data.decision==='Accepted'?{acceptedAt:new Date(),paymentStatus:'Deposit due'}:{})},$push:{activity:{type:event,actor:'client'}}},{session});if(!updated.matchedCount)throw Object.assign(new Error('Proposal not found.'),{status:404});
 });
 res.json({data:{received:true}});
}));

// Public client review endpoints (magic-link, no auth)
import { Project, ClientPortal } from '../models/journey.js';

const reviewRateLimit = rateLimit(30);

router.get('/review/:token', reviewRateLimit, wrap(async (req, res) => {
  const portal = await ClientPortal.findOne({ token: req.params.token, active: true })
    .populate({ path: 'projectId', populate: { path: 'clientId', select: 'name company email' } });
  if (!portal || !portal.projectId) return res.status(404).json({ error: { message: 'Project link expired or unavailable.' } });

  const project = portal.projectId;
  const files = project.files || [];

  // Find the latest deliverable file (video files prioritized)
  const videoFiles = files.filter(f => f.mimeType?.startsWith('video/') || f.url?.match(/\.(mp4|mov|webm|mkv)$/i));
  const latestDeliverable = videoFiles[videoFiles.length - 1] || files[files.length - 1];

  res.json({
    data: {
      project: {
        id: String(project._id),
        name: project.name,
        stage: project.stage,
        deadline: project.deadline,
        approvalStatus: project.approvalStatus,
        files: files.map(f => ({ name: f.name, url: f.url, mimeType: f.mimeType, uploadedAt: f.uploadedAt })),
        latestDeliverable: latestDeliverable ? { name: latestDeliverable.name, url: latestDeliverable.url, mimeType: latestDeliverable.mimeType } : null,
      },
      client: project.clientId ? { name: project.clientId.name, company: project.clientId.company, email: project.clientId.email } : null,
      portal: { token: portal.token, messages: portal.messages || [] },
    },
  });
}));

router.post('/review/:token', reviewRateLimit, wrap(async (req, res) => {
  const { type, text, name } = req.body;
  if (!type || !['approve', 'changes', 'message'].includes(type)) {
    return res.status(400).json({ error: { message: 'Invalid review type.' } });
  }

  const portal = await ClientPortal.findOne({ token: req.params.token, active: true })
    .populate('projectId');
  if (!portal || !portal.projectId) return res.status(404).json({ error: { message: 'Project link expired or unavailable.' } });

  const project = portal.projectId;

  // Add client message to portal
  const message = { sender: 'client', text: text || type, createdAt: new Date() };
  portal.messages = [...(portal.messages || []), message];
  await portal.save();

  // Update project approval status
  if (type === 'approve') project.approvalStatus = 'approved';
  else if (type === 'changes') project.approvalStatus = 'changes-requested';
  await project.save();

  // Record activity
  const ActivityModel = (await import('../models/index.js')).ActivityModel;
  await ActivityModel.create({
    workspaceId: project.workspaceId,
    leadId: project.clientId,
    type: `project.${type}`,
    summary: `Client ${type === 'message' ? 'sent a message' : type === 'approve' ? 'approved the deliverable' : 'requested changes'}`,
    metadata: { projectId: String(project._id), clientName: name },
  });

  res.json({ data: { received: true, approvalStatus: project.approvalStatus } });
}));

router.use('/journey',requireAuth,requirePermission('leads:write'));
const videoFormInput=z.object({title:z.string().trim().min(2).max(120),description:z.string().max(1000),services:z.array(z.string().trim().min(2).max(160)).min(1).max(20),customFields:z.array(customField).max(20),enabled:z.boolean(),notify:z.boolean(),showPackages:z.boolean().default(false)}).superRefine((v,c)=>{if(new Set(v.customFields.map(f=>f.id)).size!==v.customFields.length)c.addIssue({code:'custom',message:'Each question must have its own identifier.'});});
for(const action of ['draft','publish'])router.put('/journey/form/'+action,wrap(async(req,res)=>{
 const workspace=await WorkspaceModel.findById(req.user.workspaceId).select('profession');if(workspace?.profession!=='video-editor')return res.sendStatus(403);
 const value=videoFormInput.parse(req.body);
 if(action==='publish'){
  // Inbound enquiries are available on every plan. Packages are optional extras
  // on the public form, so a Free video editor can publish a brief form alone.
  value.showPackages=true;
 }
 const update=action==='draft'?{$set:{draft:value}}:{$set:value,$unset:{draft:1},$inc:{formVersion:1}};
 const data=await Form.findOneAndUpdate({workspaceId:req.user.workspaceId},update,{new:true});if(!data)return res.sendStatus(404);res.json({data});
}));
router.get('/journey/sequences',wrap(async(req,res)=>res.json({data:await Sequence.find({workspaceId:req.user.workspaceId}).lean()})));
router.post('/journey/sequences/:id',wrap(async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id))return res.sendStatus(404);
 const lead=await LeadModel.findOne({_id:req.params.id,workspaceId:req.user.workspaceId,archivedAt:null});
 if(!lead)return res.sendStatus(404);
 const data=await Sequence.findOneAndUpdate({workspaceId:req.user.workspaceId,leadId:lead._id},{$setOnInsert:{steps:[2,5,10].map((day,i)=>({dueAt:new Date(Date.now()+day*86400000),subject:`Following up: ${lead.service}`,content:`Hi ${lead.name}, ${['thank you for your interest in','checking in about','would you still like to discuss'][i]} ${lead.service}? Please let me know your next step.`}))}},{upsert:true,new:true});
 res.json({data});
}));
router.patch('/journey/sequences/:id',wrap(async(req,res)=>{
 return res.status(409).json({error:{message:'Use the updated follow-up editor to change or approve messages.'}});
 /* Legacy endpoint retired to keep approved outbox messages consistent.
 if(!mongoose.isValidObjectId(req.params.id))return res.sendStatus(404);
 const p=z.object({paused:z.boolean().optional(),step:z.number().int().min(0).max(2).optional(),content:z.string().min(1).max(5000).optional(),done:z.boolean().optional()}).safeParse(req.body);
 if(!p.success)return res.status(400).json({error:{message:'Invalid sequence update.'}});
 const updates={};if(p.data.paused!==undefined)updates.paused=p.data.paused;
 if(p.data.step!==undefined){if(p.data.content!==undefined)updates[`steps.${p.data.step}.content`]=p.data.content;if(p.data.done!==undefined)updates[`steps.${p.data.step}.done`]=p.data.done;}
 const data=await Sequence.findOneAndUpdate({_id:req.params.id,workspaceId:req.user.workspaceId},{$set:updates},{new:true});if(!data)return res.sendStatus(404);res.json({data}); */
}));
router.post('/journey/proposals/:id/share',requirePermission('proposals:write'),wrap(async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id))return res.sendStatus(404);
 const p=await ProposalModel.findOne({_id:req.params.id,workspaceId:req.user.workspaceId});if(!p)return res.sendStatus(404);
 if(['Accepted','Declined'].includes(p.status))return res.status(409).json({error:{message:'Create a new proposal to revise a completed decision.'}});
 const snapshot=Object.fromEntries(['title','summary','deliverables','amount','currency','deposit','timeline','terms','revisions','brandLogoUrl','brandColor','accentColor','customFields'].map(k=>[k,p[k]]));
 const expiry=p.validUntil&&new Date(p.validUntil)>new Date()?new Date(p.validUntil):new Date(Date.now()+30*86400000);
 const data=await Share.findOneAndUpdate({proposalId:p._id},{$set:{workspaceId:req.user.workspaceId,token:randomBytes(32).toString('hex'),expiresAt:expiry,snapshot,decision:'pending'},$unset:{respondent:1,respondedAt:1,viewedAt:1}},{upsert:true,new:true});
 if(p.status==='Draft'){p.status='Sent';p.sentAt=new Date();await p.save();}res.json({data});
}));
router.get('/journey/form',wrap(async(req,res)=>{
 const workspace=await WorkspaceModel.findById(req.user.workspaceId).select('profession');
 const services=roleServices[workspace?.profession]||roleServices[req.user.serviceRole]||['Custom service','Creative consultation','Content production'];
 const data=await Form.findOneAndUpdate({workspaceId:req.user.workspaceId},{$setOnInsert:{token:randomBytes(24).toString('hex'),slug:formSlug(),services,showPackages:workspace?.profession==='video-editor'}},{upsert:true,new:true});
 if(!data.slug){data.slug=formSlug();await data.save();}
 if (workspace?.profession!=='video-editor'&&roleServices[workspace?.profession]) {
  const filtered=data.services.filter(service=>services.includes(service));
  if (filtered.length !== data.services.length || !filtered.length) { data.services=filtered.length ? filtered : services; await data.save(); }
 }
 const response=data.toObject();response.token=data.slug;res.json({data:response});
}));
router.patch('/journey/form',wrap(async(req,res)=>{
 const value=z.object({enabled:z.boolean().optional(),title:z.string().trim().min(2).max(120).optional(),description:z.string().max(1000).optional(),services:z.array(z.string().trim().min(2).max(160)).min(1).max(20).optional(),customFields:z.array(customField).max(20).optional(),showPackages:z.boolean().optional(),notify:z.boolean().optional()}).parse(req.body);
 if(value.customFields){const ids=value.customFields.map(field=>field.id);if(new Set(ids).size!==ids.length)return res.status(400).json({error:{message:'Each custom field needs a different ID.'}});}
 const workspace=await WorkspaceModel.findById(req.user.workspaceId).select('profession').lean();
 const permitted=allowedServices(workspace?.profession);
 if (permitted && value.services?.some(service=>!permitted.includes(service))) return res.status(400).json({error:{message:'Choose services for your account role.'}});
 const data=await Form.findOneAndUpdate({workspaceId:req.user.workspaceId},{$set:value},{new:true});res.json({data});
}));
router.post('/journey/qualify/:id',wrap(async(req,res)=>{
 if(!mongoose.isValidObjectId(req.params.id))return res.sendStatus(404);
 const lead=await LeadModel.findOne({_id:req.params.id,workspaceId:req.user.workspaceId,archivedAt:null});
 if(!lead)return res.sendStatus(404);
 const result=qualifyInquiry(lead);lead.qualificationScore=result.score;lead.interest=result.interest;lead.nextAction=result.nextAction;await lead.save();res.json({data:result});
}));
export default router;
