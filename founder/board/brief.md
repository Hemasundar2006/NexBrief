# NexBrief - Board Brief

## Business Idea
NexBrief is a specialized CRM platform for freelancers and service businesses (especially video editors and web developers) that manages the full client lifecycle from public inquiry forms through proposals, payments, and project delivery.

## Target Customer
Freelance video editors, web developers, and creative service providers who need to manage client pipelines, send proposals, track deposits, and deliver projects professionally.

## Core Product & Pricing
- SaaS subscription with Free, Pro, and Plus tiers
- Features: inquiry forms, lead management, kanban pipeline, proposals, AI-assisted drafts, projects, invoicing, client portal, reviews
- Pricing tiers indicated but not yet public
- Video-editor specific features: service packages (Reel Starter $999, Weekly Pack $3499, Wedding Highlights $7999)

## Go-to-Market
- Online SaaS at nexbrief.com
- Public inquiry forms as viral acquisition loop (clients share forms → leads enter CRM)
- Workspace-based multi-tenancy
- Service-role scoped views (video editor vs web developer see different workflows)

## Technical Architecture
- Frontend: React 18 + Vite, deployed on Vercel
- Backend: Node.js/Express + MongoDB/Mongoose, deployed on Render
- Auth: JWT with workspace isolation, role-based permissions
- AI: OpenAI GPT-4o-mini for draft generation (quota-limited)
- Payments: Cashfree (India-focused), manual payment tracking
- File storage: Cloudinary
- Real-time: Polling-based (4s maintenance checks)

## Current State
- MVP in active development
- Recent commits add journey routes, video form editor, package library
- Landing page with waitlist exists
- Admin shell for platform owner
- Security tests exist (auth, subscription, webhook validation)
- No public pricing page yet
- No analytics/tracking visible in codebase

## Key Differentiators
1. Service-specific workflows (video editor gets packages, web dev gets different flow)
2. Public inquiry forms as lead gen mechanism
3. AI drafts integrated into workflow (not separate chat)
4. End-to-end: form → lead → proposal → payment → project → invoice → review
5. Client portal for reviews/delivery

## Open Questions
- Actual pricing for Pro/Plus tiers
- CAC/LTV metrics
- Churn rate for freelancer SaaS
- Market size for niche vertical CRM
- Competitive moat vs general CRMs (HubSpot, Pipedrive) and vertical tools (HoneyBook, Dubsado)
- International payment support beyond Cashfree (India)