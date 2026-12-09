import './legal.css';
import LandingFooter from './LandingFooter.jsx';

const documents = {
  '/privacy': {
    label: 'PRIVACY', title: 'Privacy Policy', intro: 'How NexBrief collects, uses, protects, and gives you control over your information.', sections: [
      ['Information we collect', 'We collect your name, email address, profession, workspace settings, leads, client details, proposals, projects, tasks, messages, uploaded files, usage records, and payment-request status that you choose to store. We may also receive basic technical information needed for security and performance.'],
      ['How we use information', 'We use information to provide the NexBrief workspace, manage the lead-to-project workflow, enforce plan limits, power outbound discovery, generate AI drafts when you enable AI processing, send requested service emails, prevent abuse, and provide support.'],
      ['Your client data', 'You are responsible for having a lawful basis and permission to store information about your clients and prospects. NexBrief does not sell your CRM records or use your private client data for advertising. Workspace data is isolated by account and role.'],
      ['AI and third-party services', 'AI drafts are generated only when the feature is requested and the required consent is enabled. Connected services such as email delivery, file storage, analytics, and payment providers may process limited information under their own terms. NexBrief does not store card numbers, CVV values, UPI PINs, or private payment credentials.'],
      ['Uploads and outbound discovery', 'Files uploaded to a workspace are used to provide the requested project or client workflow. Outbound results are based on publicly available or permitted provider data. You decide which prospects to save, contact, or export, and must follow applicable laws and provider terms.'],
      ['Retention and security', 'We retain information for as long as needed to provide the service, meet legal obligations, resolve disputes, maintain audit records, and protect the platform. We use authentication, access controls, encrypted connections, rate limits, and security logs. No online service can guarantee absolute security.'],
      ['Your choices', 'You can update account details, manage AI and communication preferences, export available workspace data, sign out active sessions, request deletion, or contact us about a privacy request. Some records may be retained where required for legal, security, or fraud-prevention reasons.'],
      ['Contact', 'For privacy questions or data requests, contact hello@nexbrief.in and include the account email connected to your request.']
    ]
  },
  '/terms': {
    label: 'LEGAL', title: 'Terms & Conditions', intro: 'The rules for using NexBrief responsibly and safely.', sections: [
      ['About NexBrief', 'NexBrief is a client-workspace service for freelance web developers, video editors, and independent creatives. It helps you capture inquiries, qualify leads, follow up, create proposals, collect payment references, create projects, manage delivery work, and request reviews.'],
      ['Your account', 'You must provide accurate account information, keep your credentials private, and promptly report unauthorized access. One person must not use another person’s account without permission. You are responsible for activity performed through your account.'],
      ['Acceptable use', 'Do not use NexBrief for unlawful, deceptive, abusive, fraudulent, unsolicited, or harmful activity. Do not attempt to bypass plan limits, access another workspace, scrape restricted data, upload malware, impersonate another person, or misuse public contact information.'],
      ['Your content and client relationships', 'You retain responsibility for the leads, client information, messages, files, proposals, prices, and other content you submit. You confirm that you have the rights and permissions needed to use that content and contact the people you choose to contact.'],
      ['Plans, limits, and manual upgrades', 'Free, Plus, and Pro plans include the features and usage limits shown on the current pricing and billing screens. Manual payment requests are reviewed by NexBrief and access is activated only after approval. Plan limits may change for future periods with reasonable notice.'],
      ['AI, outbound, and third-party services', 'AI output is an assistive draft, not a guarantee of accuracy. Review every draft before sending. Outbound discovery depends on available providers and public or permitted information; results may be incomplete. Email, file storage, analytics, and payment services may have separate terms.'],
      ['Availability and security', 'We work to keep NexBrief reliable but do not promise uninterrupted or error-free availability. We may pause features for maintenance, security, provider outages, or abuse prevention. Never use NexBrief as the only copy of critical business records.'],
      ['Suspension and termination', 'We may restrict or suspend access when necessary to protect users, investigate abuse, comply with law, or address unpaid or fraudulent activity. You may request account deletion from the workspace settings where available.'],
      ['Changes and contact', 'We may improve NexBrief and update these terms. Material changes will be communicated through the service or associated account contact details. Questions can be sent to hello@nexbrief.in.']
    ]
  },
  '/refund-policy': {
    label: 'BILLING', title: 'Refund and Cancellation Policy', intro: 'How NexBrief handles plan cancellation and payment issues.', sections: [
      ['Cancellation', 'You can request cancellation from the Billing screen. NexBrief sends the cancellation request to Cashfree and shows the status after provider confirmation.'],
      ['Access after cancellation', 'If the current payment period is still valid, access may remain available until the paid-through date shown in your workspace. Future recurring charges are stopped after confirmed cancellation.'],
      ['Failed payments', 'Failed renewals are recorded as failed. Access may continue during a displayed grace period where applicable and may return to the Free plan after paid access expires.'],
      ['Refund requests', 'Refund eligibility depends on the payment status, applicable law, and the circumstances of the request. Contact NexBrief support with your account email and payment reference. Do not send card or UPI credentials.'],
      ['Payment provider', 'Cashfree processes recurring payment authorization and collection. Provider payment records and verified webhook events determine the billing status shown by NexBrief.']
    ]
  }
};

export default function LegalPage({ path = window.location.pathname }) {
  const normalizedPath = path === '/privacy-policy' ? '/privacy' : path === '/terms-and-conditions' ? '/terms' : path;
  const document = documents[normalizedPath] || documents['/privacy'];
  return <div className="legal-shell"><main className="legal-page"><a className="legal-back" href="/">← Back to NexBrief</a><div className="legal-nav"><a href="/privacy">Privacy</a><a href="/terms">Terms & Conditions</a><a href="/refund-policy">Refund policy</a></div><span className="legal-kicker">NEXBRIEF · {document.label}</span><h1>{document.title}</h1><p className="legal-intro">{document.intro}</p><p className="legal-date">Last updated: December 10, 2026</p><div className="legal-sections">{document.sections.map(([heading, copy]) => <section key={heading}><h2>{heading}</h2><p>{copy}</p></section>)}</div><a className="legal-cta" href="/sign-in">Open NexBrief <span>→</span></a></main><LandingFooter includeWaitlist={false} /></div>;
}
