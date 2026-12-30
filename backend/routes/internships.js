import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { rateLimit } from '../middleware/security.js';
import { asyncHandler } from '../middleware/errors.js';
import { sendEmail } from '../services/smtpService.js';
import { offerPdf, indiaDay, hiringEmail } from '../services/offerPdf.js';

const Roles = mongoose.model('InternshipRoles', new mongoose.Schema({_id:String, titles:[String]}));
const schema = new mongoose.Schema({
  name:String, email:String, phone:String, college:String, course:String, role:String,
  portfolio:String, motivation:String, status:{type:String,default:'Applied'},
  source:{type:String,enum:['website','email'],default:'website'},
  lastMessage:{subject:String,sentAt:Date},
  invite:mongoose.Schema.Types.Mixed, offer:mongoose.Schema.Types.Mixed,
  sentOfferPdf:{type:String,select:false},
  invitedAt:Date, shortlistedAt:Date, offeredAt:Date, sendingAt:Date,
  rejectedAt:Date, rejection:mongoose.Schema.Types.Mixed
},{timestamps:true});
schema.index({email:1,role:1},{unique:true});
const Application = mongoose.model('InternshipApplication',schema);
export const groups = {
  Technical: ['Software Development Intern','UI/UX Design Intern','Product Testing & QA Intern','Data Research & Analysis Intern','AI & Automation Intern'],
  Product: ['Product Analyst Intern','Product Management Intern','UX Research Intern'],
  'Business & Marketing': ['Business Development Intern','Digital Marketing Intern','Market Research Intern','Content Creation Intern','Social Media Management Intern','Growth Marketing Intern','Community Management Intern']
};
const titles = async () => (await Roles.findById('open').lean())?.titles ?? Object.values(groups).flat();
const line = z.string().trim().min(2).max(100).regex(/^[^\r\n<>]+$/);
export const application = z.object({
  name:line,email:z.string().trim().email().max(254).toLowerCase(),
  phone:z.string().trim().regex(/^\+?[\d ()-]{7,22}$/).refine(v=>v.replace(/\D/g,'').length>=7),
  college:line,course:line,role:line,
  portfolio:z.union([z.literal(''),z.string().trim().url().max(500).regex(/^https:\/\//i)]).optional(),
  motivation:z.string().trim().min(10).max(1500),consent:z.literal(true)
});
const date = z.string().regex(/^\d{4}-\d\d-\d\d$/).refine(v=>Number.isFinite(Date.parse(v)) && new Date(v).toISOString().startsWith(v));
const note = z.string().trim().max(2000).optional();
export const actions = {
  invite:z.object({link:z.string().trim().regex(/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/),
    day:date,time:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),note})
    .refine(v=>Date.parse(v.day+'T'+v.time+':00+05:30')>Date.now()),
  shortlist:z.object({completed:z.literal(true)}),
  reject:z.object({note}).strict(),
  offer:z.object({start:date,end:date,mode:line,stipend:line,team:line,project:line,
    schedule:line,supervisor:line,deadline:date,responsibilities:z.string().trim().min(5).max(650)})
    .refine(v=>v.end>=v.start&&v.start>=v.deadline&&v.deadline>=indiaDay())
};
const bad = (res,message,status=400)=>res.status(status).json({error:{message}});
export const publicInternships = Router();
export const adminInternships = Router();
publicInternships.get('/',asyncHandler(async(req,res)=>res.set('Cache-Control','no-store').json({data:await titles(),groups})));
publicInternships.post('/',rateLimit(10,60000),asyncHandler(async(req,res)=>{
  const input=application.safeParse(req.body);
  if(!input.success) return bad(res,'Check your details, phone number and HTTPS portfolio link.');
  if(!(await titles()).includes(input.data.role)) return bad(res,'This role is closed. Refresh to see open roles.');
  try { await Application.create(input.data); }
  catch(e){ if(e.code!==11000) throw e; }
  res.status(201).json({message:'Thank you for applying! We keep one application per email and role. Watch your inbox for interview updates.'});
}));
const manualApplication=application.pick({name:true,email:true,role:true,portfolio:true})
  .extend({phone:application.shape.phone.optional()}).strict();
adminInternships.post('/manual',asyncHandler(async(req,res)=>{
  const input=manualApplication.safeParse(req.body);
  if(!input.success)return bad(res,'Check the name, email, phone and résumé link.');
  if(!(await titles()).includes(input.data.role))return bad(res,'Choose an open role. Refresh to see the latest roles.');
  try{
    const data=await Application.create({...input.data,source:'email'});
    res.status(201).json({data});
  }catch(e){
    if(e.code!==11000)throw e;
    return bad(res,'This email already has an application for that role. Open the existing application to send mail.',409);
  }
}));
adminInternships.put('/roles',asyncHandler(async(req,res)=>{
  const input=z.array(line).max(40).safeParse(req.body.titles);
  if(!input.success || new Set(input.data.map(v=>v.toLowerCase())).size!==input.data.length) return bad(res,'Use distinct role names, each 2–100 characters.');
  await Roles.updateOne({_id:'open'},{$set:{titles:input.data}},{upsert:true});
  res.json({data:input.data});
}));
adminInternships.get('/',asyncHandler(async(req,res)=>{
  const page=Math.max(1,parseInt(req.query.page,10)||1);
  const shortlist=req.query.shortlist==='true';
  const statuses=shortlist?['Shortlisted','Offer sent']:['Applied','Invited','Shortlisted','Offer sent','Rejected'];
  const {status,role}=req.query;
  if(status!==undefined&&!statuses.includes(status))return bad(res,'Choose a valid application status.');
  if(role!==undefined&&!line.safeParse(role).success)return bad(res,'Choose a valid internship role.');
  const filter=shortlist?{shortlistedAt:{$ne:null},status:{$in:statuses}}:{};
  if(status)filter.status=status;
  if(role)filter.role=role;
  const [data,total,roles,pastRoles]=await Promise.all([
    Application.find(filter).sort({_id:-1}).skip((page-1)*30).limit(30).lean(),
    Application.countDocuments(filter),titles(),Application.distinct('role')
  ]);
  const filterRoles=[...new Set([...roles,...pastRoles])].sort();
  res.set('Cache-Control','no-store').json({data,total,roles,filterRoles});
}));

const escape = s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const messageSchema=z.object({subject:line,body:z.string().trim().min(2).max(3000)}).strict();
adminInternships.post('/:id/message',rateLimit(10),asyncHandler(async(req,res)=>{
  const input=messageSchema.safeParse(req.body);
  if(!input.success||!mongoose.isObjectIdOrHexString(req.params.id))return bad(res,'Check the email subject and message.');
  const person=await Application.findById(req.params.id).lean();
  if(!person)return bad(res,'Application not found.',404);
  const {subject,body}=input.data;
  const text=['Dear '+person.name+',',body,'NexBrief Hiring Team'].join('\n\n');
  const html='<div style="max-width:600px;font:16px/1.6 Arial;color:#171717"><b>nexbrief.</b><p>'+escape(text).replaceAll('\n','<br>')+'</p></div>';
  const key='applicant-'+person._id+'-'+createHash('sha256').update(JSON.stringify([subject,text])).digest('hex');
  try{
    await sendEmail({to:person.email,subject,text,html,key});
  }catch{
    return bad(res,'Email was not confirmed. Check Resend before retrying.',502);
  }
  const data=await Application.findOneAndUpdate({_id:person._id},{$set:{lastMessage:{subject,sentAt:new Date()}}},{returnDocument:'after'});
  res.json({data});
}));
export function letter(person,action,v){
  const invite=action==='invite';
  const subject=invite?'NexBrief internship interview':action==='reject'?'Update on your NexBrief internship application':'NexBrief internship offer letter';
  const text=action==='reject'?
    ['Dear '+person.name+',','Thank you for the time you put into your application for the '+person.role+' position at NexBrief.',
      'We have decided not to move forward with your application for this role.',v.note,
      'We appreciate your interest and wish you the best in your search.','NexBrief Hiring Team']:invite?
    ['Dear '+person.name+',','Thank you for applying for the '+person.role+' position at NexBrief. We would like to meet you on Google Meet.',
      v.day+' at '+v.time+' IST (India)',v.link,'Please join five minutes early and have a project or work sample ready.',v.note,'All the best!','NexBrief Hiring Team']:
    ['Dear '+person.name+',','We are pleased to offer you the position of '+person.role+' at NexBrief.',
      'Your signed offer letter is attached. Please review the dates, responsibilities and stipend.',
      'Please reply by '+v.deadline+' (IST) with your offer reference and confirm that you can start on '+v.start+'.',
      'Hemasundar Maroti, Founder','NexBrief'];
  const paragraphs=text.filter(Boolean);
  const html='<div style="max-width:600px;margin:auto;padding:28px;border:1px solid #ddd;font:16px/1.6 Arial;color:#171717"><b>nexbrief.</b><h2>'+subject+'</h2>'+
    paragraphs.map(p=>invite&&p===v.link?'<a style="display:inline-block;background:#161616;color:white;padding:12px 20px;border-radius:10px" href="'+v.link+'">Join Google Meet</a>':'<p>'+escape(p).replaceAll('\n','<br>')+'</p>').join('')+'</div>';
  return {to:person.email,subject,text:paragraphs.join('\n\n'),html,key:'intern-'+person._id+'-'+createHash('sha256').update(html).digest('hex')};
}
adminInternships.get('/:id/offer-pdf',asyncHandler(async(req,res)=>{
  if(!mongoose.isObjectIdOrHexString(req.params.id))return bad(res,'Unknown application.');
  const person=await Application.findById(req.params.id).select('+sentOfferPdf').lean();
  if(person?.status!=='Offer sent')return bad(res,'No sent offer found.',404);
  res.set('Cache-Control','private, no-store');
  if(person.sentOfferPdf)return res.json({pdf:person.sentOfferPdf});
  // Older applications stored the terms but did not archive the attachment.
  if(!person.offer?.issued)return bad(res,'The original offer details are incomplete.',409);
  try{
    const pdf=await offerPdf(person,person.offer);
    return res.json({pdf:pdf.toString('base64'),regenerated:true});
  }catch{return bad(res,'Could not recreate this offer letter.',422);}
}));
adminInternships.post('/:id/preview',asyncHandler(async(req,res)=>{
  if(!mongoose.isObjectIdOrHexString(req.params.id))return bad(res,'Unknown application.');
  const input=actions.offer.safeParse(req.body);
  if(!input.success)return bad(res,'Complete the offer fields. The acceptance deadline must be between today and the start date.');
  const person=await Application.findById(req.params.id).lean();
  if(person?.status!=='Shortlisted')return bad(res,'Only shortlisted applicants can receive offers.',409);
  const issued=indiaDay();
  try{
    const pdf=await offerPdf(person,{...input.data,issued});
    res.set('Cache-Control','no-store').json({issued,pdf:pdf.toString('base64')});
  }catch(e){return bad(res,e.message.startsWith('Use Latin')?e.message:'Unable to generate the PDF.');}
}));
adminInternships.post('/:id/:action',asyncHandler(async(req,res)=>{
  const {id,action}=req.params;
  if(!mongoose.isObjectIdOrHexString(id)||!Object.hasOwn(actions,action))return bad(res,'Unknown application or action.');
  const parsed=actions[action].safeParse(req.body);
  if(!parsed.success)return bad(res,action==='invite'?'Use a Google Meet link without query parameters and a future time in IST.':'Check all fields and the date range.');
  const status={invite:'Applied',shortlist:'Invited',offer:'Shortlisted',reject:{$in:['Applied','Invited','Shortlisted']}}[action];
  if(action==='offer'&&req.body.issued!==indiaDay())return bad(res,'Preview the offer again before sending.',409);
  const available=$date=>({$or:[{sendingAt:null},{sendingAt:{$lt:new Date($date-120000)}}]});
  const conflict=()=>bad(res,'This application has changed or is being processed. Refresh the list.',409);
  if(action==='shortlist'){
    const row=await Application.findOneAndUpdate({_id:id,status,...available(Date.now())},{$set:{status:'Shortlisted',shortlistedAt:new Date()}},{returnDocument:'after'});
    return row?res.json({data:row}):conflict();
  }
  const sendingAt=new Date();
  const person=await Application.findOneAndUpdate({_id:id,status,...available(Date.now())},{$set:{sendingAt}});
  if(!person)return conflict();
  const lock={_id:id,status,sendingAt};
  const details=parsed.data;
  const mail=letter(person,action,details);
  mail.replyTo=hiringEmail;
  if(action==='offer'){
    details.issued=req.body.issued;
    details.signatory='Hemasundar Maroti, Founder';
    try{
      const pdf=await offerPdf(person,details);
      mail.attachments=[{filename:'NexBrief-Internship-Offer.pdf',content:pdf.toString('base64')}];
      mail.key+='-'+createHash('sha256').update(pdf).digest('hex');
    }catch{
      await Application.updateOne(lock,{$unset:{sendingAt:1}});
      return bad(res,'Could not generate the signed PDF. No email was sent.');
    }
  }
  try { await sendEmail(mail); }
  catch(e){
    await Application.updateOne(lock,{$unset:{sendingAt:1}});
    return bad(res,e.code==='RESEND_NOT_CONFIGURED'?'Configure Resend and the sender address first.':'Email was not confirmed. Check Resend before retrying.',502);
  }
  const update=action==='invite'?{status:'Invited',invitedAt:new Date(),invite:details}
    :action==='reject'?{status:'Rejected',rejectedAt:new Date(),rejection:details}
    :{status:'Offer sent',offeredAt:new Date(),offer:details,sentOfferPdf:mail.attachments[0].content};
  const row=await Application.findOneAndUpdate(lock,{$set:update,$unset:{sendingAt:1}},{returnDocument:'after'});
  return row?res.json({data:row}):conflict();
}));
