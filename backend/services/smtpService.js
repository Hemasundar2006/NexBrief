const configured = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
function senderAddress() {
  const value = String(process.env.EMAIL_FROM || '').trim();
  if (/^[^<>\s]+\s+[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+$/.test(value)) {
    const split = value.lastIndexOf(' ');
    return `${value.slice(0, split)} <${value.slice(split + 1)}>`;
  }
  return value;
}

export function smtpReady() { return configured; }

async function sendEmail({ to, subject, text, html, key }) {
  if (!configured) throw Object.assign(new Error('Resend is not configured.'), { code: 'RESEND_NOT_CONFIGURED' });
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', ...(key ? { 'Idempotency-Key': key } : {}) },
    body: JSON.stringify({ from: senderAddress(), to: [to], subject, text, html }),
    signal: AbortSignal.timeout(20000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.id) throw Object.assign(new Error(body.message || `Resend rejected the email (${response.status}).`), { code: 'RESEND_DELIVERY_FAILED', status: response.status });
  return body;
}
const date = value => new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
const appUrl = () => process.env.FRONTEND_URL || '';
const productText = 'NexBrief keeps your client work moving from first inquiry to proposal, deposit, project delivery, and final payment. You can now also use Outbound to research public businesses by location and service, review the opportunities, and save the right prospects to your CRM.';
const productBannerUrl = () => `${appUrl()}/images/nexbrief-product-banner.png`;
const productHtml = `<div style="margin:24px 0;border:1px solid #e7e7e7;border-radius:10px;overflow:hidden;background:#fafafa"><img src="${productBannerUrl()}" alt="NexBrief — turn client leads into paid projects" style="display:block;width:100%;height:auto"><div style="padding:16px"><strong>New in NexBrief: Outbound</strong><p style="margin:6px 0 0;color:#666">Find relevant public businesses by location and service, review their details, and save the best prospects into your CRM before you reach out.</p></div></div>`;
const layout = body => `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#171717;max-width:600px">${body}${productHtml}<p style="color:#666">The NexBrief team</p></div>`;
const generic = ({ to, subject, title, message, action, key }) => sendEmail({ to, subject, key, text: `${title}\n\n${message}\n\n${productText}${action ? `\n\n${action.label}: ${action.url}` : ''}\n\nThe NexBrief team`, html: layout(`<h2>${title}</h2><p>${message.replaceAll('\n','<br>')}</p>${action ? `<p><a href="${action.url}">${action.label} →</a></p>` : ''}`) });
export function sendBetaAccessEmail({ to, name, expiresAt }) { return generic({to,key:`beta-access-${to}-${new Date(expiresAt).toISOString()}`,subject:'Your NexBrief Pro beta access is ready',title:'Your Pro beta access is ready',message:`Hi ${name},\nYour founding beta access is available until ${date(expiresAt)}. Register with this email to activate it.`,action:{label:'Create your NexBrief account',url:`${appUrl()}/start-free`}}); }
export function sendWelcomeEmail({ to, name, plan, expiresAt }) { const beta = plan === 'pro' && expiresAt ? `Your founding beta includes Pro access until ${date(expiresAt)}.` : ''; return generic({to,key:`welcome-${to}`,subject:'Welcome to NexBrief',title:'Welcome to NexBrief',message:`Hi ${name},\nYour workspace is ready. ${beta}`,action:{label:'Open your workspace',url:`${appUrl()}/`}}); }
export function sendManualProAccessEmail({ to, name, expiresAt }) { return generic({to,key:`manual-pro-${to}-${new Date(expiresAt).toISOString()}`,subject:'NexBrief Pro access has been granted',title:'Pro access granted',message:`Hi ${name},\nThe NexBrief admin granted your account Pro access until ${date(expiresAt)}.`,action:{label:'Open your workspace',url:`${appUrl()}/`}}); }
export function sendManualPlanApprovedEmail({ to, name, plan, billingCycle, amount, expiresAt }) { return generic({to,key:`manual-plan-approved-${to}-${plan}-${expiresAt}`,subject:`Your NexBrief ${plan} access is approved`,title:`${plan} access approved`,message:`Hi ${name},\nYour manual payment for the ${plan} ${billingCycle.toLowerCase()} plan (INR ${amount}) was approved. Your access is active until ${date(expiresAt)}.`,action:{label:'Open your workspace',url:`${appUrl()}/`}}); }
export function sendClientReviewEmail({ to, freelancerName, projectName, reviewUrl, expiresAt }) { return generic({to,key:`review-request-${reviewUrl}`,subject:`Review requested: ${projectName} — ${freelancerName}`,title:'Review requested',message:`${freelancerName} shared a deliverable for “${projectName}”. This link expires on ${date(expiresAt)}.`,action:{label:'Review deliverable',url:reviewUrl}}); }
export function sendNewInquiryEmail({ to, clientName, service, workspaceUrl = `${appUrl()}/` }) { return generic({to,key:`new-inquiry-${to}-${clientName}-${service}`,subject:'A new inquiry arrived in NexBrief',title:'New inquiry received',message:`${clientName} sent a new inquiry for ${service}.`,action:{label:'Review inquiry',url:workspaceUrl}}); }
export function sendProposalDecisionEmail({ to, clientName, proposalTitle, decision, workspaceUrl = `${appUrl()}/` }) { return generic({to,key:`proposal-decision-${to}-${proposalTitle}-${decision}`,subject:`Proposal ${decision.toLowerCase()}: ${proposalTitle}`,title:`Proposal ${decision}`,message:`${clientName} has ${decision.toLowerCase()} your proposal “${proposalTitle}”.`,action:{label:'Open workspace',url:workspaceUrl}}); }
export function sendPaymentUpdateEmail({ to, clientName, proposalTitle, status, amount, currency = 'INR', workspaceUrl = `${appUrl()}/` }) { return generic({to,key:`payment-${to}-${proposalTitle}-${status}-${amount}`,subject:`Payment update: ${proposalTitle}`,title:'Payment update',message:`${clientName}, payment for “${proposalTitle}” is now ${status}${amount != null ? ` (${currency} ${amount})` : ''}.`,action:{label:'View payment',url:workspaceUrl}}); }
export function sendSubscriptionActivatedEmail({ to, name, plan, billingCycle, amount, currency = 'INR', nextBillingDate }) { return generic({to,key:`subscription-active-${to}-${plan}-${billingCycle}-${nextBillingDate || ''}`,subject:`Your NexBrief ${plan} subscription is active`,title:'Subscription activated',message:`Hi ${name},\nYour ${plan} ${billingCycle.toLowerCase()} plan is active at ${currency} ${amount}. Next billing: ${nextBillingDate ? date(nextBillingDate) : 'as scheduled'}.`,action:{label:'Manage billing',url:`${appUrl()}/billing`}}); }
export function sendSubscriptionPaymentEmail({ to, name, status, amount, currency = 'INR', nextBillingDate }) { return generic({to,key:`subscription-payment-${to}-${status}-${amount}-${nextBillingDate || ''}`,subject:`NexBrief subscription payment ${status.toLowerCase()}`,title:`Subscription payment ${status.toLowerCase()}`,message:`Hi ${name},\nYour subscription payment of ${currency} ${amount} was marked ${status.toLowerCase()}.${nextBillingDate ? ` Next billing: ${date(nextBillingDate)}.` : ''}`,action:{label:'View billing',url:`${appUrl()}/billing`}}); }
export function sendPasswordResetEmail({ to, name, resetUrl }) { return generic({to,key:`password-reset-${to}-${resetUrl}`,subject:'Reset your NexBrief password',title:'Reset your password',message:`Hi ${name},\nUse the secure link below to choose a new password. If you did not request this, ignore this email.`,action:{label:'Reset password',url:resetUrl}}); }
export function sendSecurityNotificationEmail({ to, name, event, ip }) { return generic({to,key:`security-${to}-${event}-${ip || ''}`,subject:'NexBrief security notification',title:'Security notification',message:`Hi ${name},\n${event}${ip ? `\nIP address: ${ip}` : ''}. If this was not you, secure your account immediately.`,action:{label:'Open account settings',url:`${appUrl()}/settings`}}); }
export function sendProjectUpdateEmail({ to, clientName, projectName, update, projectUrl = `${appUrl()}/projects` }) { return generic({to,key:`project-update-${to}-${projectName}-${update}`,subject:`Project update: ${projectName}`,title:'Project update',message:`${clientName},\n${update}`,action:{label:'View project',url:projectUrl}}); }
