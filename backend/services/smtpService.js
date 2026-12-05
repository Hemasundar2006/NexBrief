const configured = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

export function smtpReady() { return configured; }

async function sendEmail({ to, subject, text, html, key }) {
  if (!configured) throw Object.assign(new Error('Resend is not configured.'), { code: 'RESEND_NOT_CONFIGURED' });
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', ...(key ? { 'Idempotency-Key': key } : {}) },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, text, html }),
    signal: AbortSignal.timeout(20000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.id) throw Object.assign(new Error(body.message || `Resend rejected the email (${response.status}).`), { code: 'RESEND_DELIVERY_FAILED', status: response.status });
  return body;
}
const date = value => new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
export function sendBetaAccessEmail({ to, name, expiresAt }) { return sendEmail({ to, subject: 'Your NexBrief Pro beta access is ready', text: `Hi ${name},\n\nYour NexBrief founding beta access is ready until ${date(expiresAt)}. Register with this email to activate it.\n\n${process.env.FRONTEND_URL || ''}/start-free\n\nThe NexBrief team`, html: `<p>Hi ${name},</p><p>Your NexBrief founding beta access is ready until <strong>${date(expiresAt)}</strong>.</p><p>Register with this email to activate it.</p><p><a href="${process.env.FRONTEND_URL || ''}/start-free">Create your NexBrief account</a></p><p>The NexBrief team</p>` }); }
export function sendWelcomeEmail({ to, name, plan, expiresAt }) { const beta = plan === 'pro' && expiresAt ? `Your founding beta includes Pro access until ${date(expiresAt)}.` : ''; return sendEmail({ to, subject: 'Welcome to NexBrief', text: `Hi ${name},\n\nWelcome to NexBrief. Your workspace is ready.\n${beta}\n\nOpen your workspace: ${process.env.FRONTEND_URL || ''}/\n\nThe NexBrief team`, html: `<p>Hi ${name},</p><p>Welcome to NexBrief. Your workspace is ready.</p>${beta ? `<p>${beta}</p>` : ''}<p><a href="${process.env.FRONTEND_URL || ''}/">Open your workspace</a></p><p>The NexBrief team</p>` }); }
export function sendManualProAccessEmail({ to, name, expiresAt }) { return sendEmail({ to, subject: 'NexBrief Pro access has been granted', text: `Hi ${name},\n\nThe NexBrief admin granted your account Pro access until ${date(expiresAt)}.\n\n${process.env.FRONTEND_URL || ''}/\n\nThe NexBrief team`, html: `<p>Hi ${name},</p><p>The NexBrief admin granted your account <strong>Pro access</strong> until <strong>${date(expiresAt)}</strong>.</p><p><a href="${process.env.FRONTEND_URL || ''}/">Open your workspace</a></p><p>The NexBrief team</p>` }); }
export function sendClientReviewEmail({ to, freelancerName, projectName, reviewUrl, expiresAt }) { return sendEmail({ to, subject: `Review requested: ${projectName} — ${freelancerName}`, text: `Hi,\n\n${freelancerName} shared a deliverable for "${projectName}" and would like your feedback.\n\nReview: ${reviewUrl}\n\nThis link expires on ${date(expiresAt)}.`, html: `<p>Hi,</p><p><strong>${freelancerName}</strong> shared a deliverable for <strong>${projectName}</strong>.</p><p><a href="${reviewUrl}">Review deliverable →</a></p><p>This link expires on <strong>${date(expiresAt)}</strong>.</p>` }); }
