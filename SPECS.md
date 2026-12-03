# NexBrief — Fix Specifications

**Plain English specs for every feature that closes the gaps found in Board Review, Competitor Analysis, and Consumer Panel.**

---

## How to Read This

Each spec has:
- **Gap it fixes** — which buyer objection / board condition / competitor weakness this solves
- **What it does** — simple description
- **User story** — "As a [person], I want to [action], so that [outcome]"
- **Acceptance criteria** — testable "done" definition
- **Priority** — P0 (ship before launch) / P1 (ship within 30 days) / P2 (ship within 90 days)

---

## 1. TRUST & DATA OWNERSHIP (P0 — Blockers for Launch)

### 1.1 One-Click Data Export (CSV/JSON)

**Gap it fixes:** "What happens to my client data if I stop paying?" (Panel: 4 buyers, Board: FUND IF condition, Competitors: HoneyBook/Dubsado lock-in complaints)

**What it does:** A single button in Settings → "Export My Data" downloads a ZIP with:
- `clients.csv` — name, email, company, phone, tags, notes, source, created date
- `proposals.csv` — title, client, amount, currency, status, deposit, timeline, sent date, accepted date
- `projects.csv` — name, client, status, budget, deadline, stage, tasks, revisions
- `invoices.csv` — number, client, amount, status, due date, paid date
- `packages.json` — all service templates with deliverables, pricing, terms
- `forms.json` — inquiry form configuration
- `README.txt` — explains each file, column meanings, how to import elsewhere

**User story:** As a freelance editor who's been burned by HoneyBook, I want to export everything in 30 seconds, so I never feel trapped.

**Acceptance criteria:**
- [ ] Export completes in <30 seconds for 500 clients, 200 proposals, 100 projects
- [ ] Files open cleanly in Excel, Google Sheets, Notion import
- [ ] No data loss — every field in the database appears in export
- [ ] Button visible on Free plan (not gated)
- [ ] "Your data, always yours" copy appears next to button and on pricing page

---

### 1.2 60-Day Money-Back Guarantee

**Gap it fixes:** "I've tried 3 CRMs and they all wasted my time" (Panel: trust objection #1, Board: Offers lens condition)

**What it does:**
- Settings → Billing → "Request Refund" button (visible only within 60 days of first payment)
- One-click: no forms, no questions, no support ticket required
- Refund processed to original payment method within 5 business days
- Bonus: if they used the product, they keep exported data (see 1.1)
- Guarantee copy on pricing page, checkout, and onboarding email #1

**User story:** As a skeptical editor, I want to try NexBrief risk-free for 60 days, so I only pay if it actually saves me time.

**Acceptance criteria:**
- [ ] Refund button works without human approval
- [ ] Stripe/Paddle webhook handles partial refunds correctly
- [ ] Email confirmation sent instantly with refund timeline
- [ ] Guarantee copy: "Close 2+ deals in 60 days or full refund — no questions"
- [ ] Analytics track: refund rate, reason (optional field), NPS of refunders

---

### 1.3 Five Video Case Studies (Not Text)

**Gap it fixes:** "No proof it works — feels like vaporware" (Board: Offers lens #1 killer, Panel: trust objection)

**What it does:** A `/case-studies` page with 5 videos (3-5 min each), each showing:
- Editor intro (name, niche, years, revenue before/after)
- **Live screen recording** of their workflow: inquiry form → AI proposal → client accepts → deposit collected → project delivered → review requested
- Specific metrics: "Saved 6 hrs/week on admin," "Collected $12k in deposits last quarter," "Cut proposal time from 45 min to 8 min"
- Unedited — includes a moment where something glitches and they show how they handle it
- Downloadable: their package list, proposal template, form questions

**User story:** As an editor evaluating CRMs, I want to see a real person like me use the product on a real project, so I can judge if it actually works.

**Acceptance criteria:**
- [ ] 5 editors recruited (different niches: wedding, corporate, social, event, YouTube)
- [ ] Each gets 3 months free Pro in exchange for recording
- [ ] Videos hosted on NexBrief YouTube + embedded on site
- [ ] Each video has: timestamped chapters, metrics overlay, download links
- [ ] Page shows aggregate: "5 editors • 2,840 hrs saved • $187k deposits collected"

---

## 2. CLIENT EXPERIENCE — NO PORTAL FRICTION (P0)

### 2.1 Magic-Link Client Review (Zero Login)

**Gap it fixes:** "Clients won't use a portal — they reply in iMessage/email" (Panel: 3 buyers, Competitors: #5 complaint across all)

**What it does:**
- When freelancer clicks "Send for Review" on a deliverable:
  - System generates a unique, expiring link: `nexbrief.com/r/abc123xyz`
  - Email sent from freelancer's address (via SendGrid/Mailgun) with subject: "Review: [Project Name] — [Freelancer Name]"
  - Client clicks link → opens in browser → sees video player + comment sidebar
  - **No account, no password, no "create account" prompt**
  - Client types timestamped comments: "0:12 — change music here"
  - Client clicks "Approve" or "Request Changes" — freelancer gets instant notification
  - Link expires after 14 days or on approval (configurable)
  - Freelancer sees all feedback in project timeline, can reply inline

**User story:** As an editor, I want my client to review a video in one click from their phone, so I get approval in hours not days.

**Acceptance criteria:**
- [ ] Link works on mobile Safari/Chrome without app install
- [ ] Video streams (not downloads) — supports 4K, HDR, vertical 9:16
- [ ] Timestamped comments sync to video player scrubber
- [ ] "Approve" / "Request Changes" buttons are unmissable
- [ ] Freelancer gets push/email/Slack notification within 10 seconds
- [ ] Link expires automatically; freelancer can extend from dashboard
- [ ] Works with Frame.io embed fallback (if client prefers Frame.io)

---

### 2.2 Frame.io Native Integration (Bidirectional)

**Gap it fixes:** "I need Frame.io — another tool is just more tabs" (Panel: P005, P017; Competitors: Workspace369 has it, others don't)

**What it does:**
- Settings → Integrations → "Connect Frame.io" (OAuth)
- When freelancer creates a project in NexBrief:
  - Option: "Create Frame.io review folder automatically"
  - NexBrief pushes: project name, client email, deliverable specs
- When client comments in Frame.io:
  - Comments sync to NexBrief project timeline in real time
  - Freelancer sees Frame.io comments alongside NexBrief comments (tabbed)
- When freelancer marks "Approved" in NexBrief:
  - Frame.io status updates to "Approved" automatically
- When freelancer uploads new version in NexBrief:
  - Pushes to Frame.io as new version (not duplicate)

**User story:** As an editor who lives in Frame.io, I want client feedback to appear in my CRM automatically, so I never miss a comment.

**Acceptance criteria:**
- [ ] OAuth flow completes in <3 clicks
- [ ] Sync latency <5 seconds (Frame.io webhook → NexBrief)
- [ ] No duplicate comments — deduplicated by Frame.io comment ID
- [ ] Freelancer can choose per-project: NexBrief review OR Frame.io OR both
- [ ] If Frame.io disconnects, graceful error + re-connect button

---

### 2.3 Progressive Inquiry Forms (3 Fields First)

**Gap it fixes:** "Clients hate filling long forms" (Panel: habit objection, Competitors: forms are static walls)

**What it does:**
- Form builder: drag-and-drop fields, but **auto-splits into steps**
- Step 1 (always shown): Name, Email, Project Type (dropdown: Reel / Corporate / Wedding / Other)
- Step 2 (after submit): Budget range, Timeline, Reference links — **pre-filled from IP/email lookup** (Clearbit/FullContact free tier)
- Step 3 (optional): Custom questions freelancer added
- Client sees progress bar: "Step 1 of 3 — 30 seconds"
- Freelancer gets lead notification after Step 1 (can follow up even if client drops off)

**User story:** As a freelancer, I want clients to start my form and actually finish it, so I get more qualified leads.

**Acceptance criteria:**
- [ ] Step 1 completion rate >80% (vs ~40% for long forms)
- [ ] Pre-fill works for 60%+ of business emails (Clearbit free tier)
- [ ] Partial lead (Step 1 only) appears in dashboard with "incomplete" badge
- [ ] Freelancer can customize which fields go in which step
- [ ] Mobile-first: single column, large tap targets, auto-focus

---

## 3. AI PROPOSALS THAT SOUND LIKE YOU (P0)

### 3.1 Voice Training from Past Proposals

**Gap it fixes:** "AI proposals sound generic — clients will know" (Panel: 3 buyers, Board: Product lens condition)

**What it does:**
- Onboarding: "Upload 3-5 proposals you've sent (PDF/DOCX/TXT)"
- System extracts: tone, sentence length, vocabulary, pricing language, structure
- Creates a **Voice Profile** per freelancer (stored privately)
- When generating a proposal: AI uses Voice Profile + Package + Inquiry Data
- Output shows: "Voice match: 92%" — freelancer can regenerate or edit
- Freelancer can create multiple voices: "Corporate Formal," "Casual Creative," "Wedding Warm"

**User story:** As an editor with a distinct voice, I want AI proposals to sound like me, so clients don't feel I'm phoning it in.

**Acceptance criteria:**
- [ ] Training completes in <2 minutes per proposal
- [ ] Voice match score correlates with blind test (editors pick AI vs human)
- [ ] Freelancer can edit Voice Profile manually (tone sliders: formal↔casual, brief↔detailed)
- [ ] Multiple voices per account (max 5 on Pro, unlimited on Studio)
- [ ] Voice Profile exports with data export (1.1)

---

### 3.2 Structured Proposal Generation (Locked + Editable Sections)

**Gap it fixes:** "AI hallucinates scope/pricing" (Panel: trust objection, Board: Product lens)

**What it does:**
- Proposal = **Locked sections** (auto-filled from data) + **Editable sections** (freelancer writes)
- **Locked (AI fills, freelancer cannot break structure):**
  - Client name, company, project title
  - Package name, price, currency, deposit %
  - Deliverables list (from package)
  - Revisions included, timeline, availability
  - Payment terms, cancellation policy
- **Editable (freelancer writes in their voice):**
  - "Why this approach" (1-2 paragraphs)
  - "What makes this project exciting" (personal note)
  - Custom terms/notes
- AI only writes the **Editable sections** — Locked sections come from database

**User story:** As an editor, I want AI to handle the boring repetitive parts of proposals, while I focus on the creative pitch.

**Acceptance criteria:**
- [ ] Locked sections never hallucinate — sourced from package + inquiry data
- [ ] Editable sections have AI "Generate" button using Voice Profile
- [ ] Freelancer can toggle any section between Locked/Editable
- [ ] Proposal preview shows exactly what client sees
- [ ] Version history: every edit saved, can revert

---

### 3.3 Proposal Lab (Public Gallery)

**Gap it fixes:** "Show me real AI proposals for my niche" (Panel: flip factor #5)

**What it does:** Public page `/proposal-lab` with:
- 20+ real proposals (anonymized) across niches: Wedding, Corporate, Social, Event, YouTube, Documentary
- Each shows: **AI draft** → **Human edit** → **Final sent** → **Result** (accepted/declined, value)
- Filters: niche, project value, package type
- "Copy structure" button — imports package + section structure to freelancer's account
- Editors can submit their own (moderated) for community credit

**User story:** As an editor, I want to see what good AI proposals look like for my niche, so I can trust the output.

**Acceptance criteria:**
- [ ] 20 proposals at launch (recruit from beta editors)
- [ ] Each has side-by-side diff view (AI → Human → Final)
- [ ] Searchable by keyword: "deposit," "revisions," "timeline"
- [ ] "Copy structure" creates package + proposal template in 1 click
- [ ] No client-identifiable data ever shown

---

## 4. ONBOARDING THAT DELIVERS VALUE IN 48 HOURS (P0)

### 4.1 Concierge Setup (Free for First 100)

**Gap it fixes:** "Setting up packages and forms takes time I don't have" (Panel: top objection, Board: 48hr guarantee condition)

**What it does:**
- After signup: "Want us to set it up for you? Free for first 100 editors."
- 15-min Calendly call with NexBrief specialist
- Specialist builds:
  - 3 packages (based on editor's current pricing)
  - 1 inquiry form (branded, embedded on their site)
  - 1 proposal template (with their Voice Profile trained)
  - 1 email sequence (inquiry → proposal → follow-up)
- Editor gets: recording of the call, written handoff doc, all assets in their account
- Available in English, Spanish, Portuguese (top editor markets)

**User story:** As a busy editor, I want an expert to set up my CRM in 15 minutes, so I can start sending proposals today.

**Acceptance criteria:**
- [ ] 100 slots tracked; counter on landing page ("47/100 spots left")
- [ ] Call scheduled within 2 business days of request
- [ ] All assets live in editor's account by end of call
- [ ] Editor sends first real proposal within 24 hours
- [ ] Specialist team: 2 people initially (scale with demand)

---

### 4.2 Template Packs by Niche (Pre-Loaded)

**Gap it fixes:** "I don't know what packages to create" (Panel: early-career editors, Board: simplicity condition)

**What it does:** Onboarding step: "Choose your starter pack" (single select):
| Pack | Packages Included | Best For |
|------|-------------------|----------|
| **Wedding Editor** | Highlight Film ($3,500), Same-Day Edit ($1,200), Raw Footage Delivery ($500) | Wedding videographers |
| **Corporate Video** | Brand Film ($5,000), Testimonial Series ($2,500), Event Recap ($1,800) | Corporate/brand editors |
| **Social Media** | Reel Package 4/mo ($1,200), TikTok/Reels 8/mo ($2,000), UGC Batch ($800) | Creator economy editors |
| **Event/Conference** | Highlight Reel ($2,500), Session Recordings ($3,000), Promo Teaser ($1,000) | Event videographers |
| **YouTube/Retainer** | Monthly Retainer 4 vids ($3,500), Thumbnail Pack ($300), Shorts Pack ($500) | Channel editors |

- Selecting a pack: auto-creates packages, proposal template, form questions
- Fully editable — just a starting point
- "Custom" option: blank slate for experienced editors

**User story:** As a new editor, I want proven packages for my niche so I don't guess pricing.

**Acceptance criteria:**
- [ ] 5 packs at launch; community can submit new packs (moderated)
- [ ] Pack selection takes <30 seconds
- [ ] All packages have: deliverables, revisions, timeline, deposit %, terms pre-filled
- [ ] Prices are editable; suggested prices based on 2024 market survey
- [ ] Pack choice tracked for analytics (which niches convert)

---

### 4.3 One-Click Importers (HoneyBook, Dubsado, Bonsai, Notion)

**Gap it fixes:** "Switching costs are too high — I'm stuck" (Panel: P011, P013; Competitors: lock-in complaints)

**What it does:** Settings → Import Data → Choose source:
- **HoneyBook/Dubsado/Bonsai:** Upload CSV export → auto-maps 80%+ fields
- **Notion:** Connect workspace → selects databases → maps to NexBrief schema
- **CSV (generic):** Drag-drop → column mapper with AI suggestions
- Preview: shows 10 sample records before confirm
- Import runs in background; email when done
- Rollback button: "Undo import" within 24 hours

**User story:** As an editor leaving HoneyBook, I want my clients, packages, and proposals in NexBrief in 10 minutes, not 10 hours.

**Acceptance criteria:**
- [ ] HoneyBook/Dubsado/Bonsai CSV import: 80%+ fields auto-mapped correctly
- [ ] Notion import: handles relations, multi-select, files
- [ ] Import of 1,000 clients completes in <5 minutes
- [ ] Rollback restores exact pre-import state
- [ ] Import log shows: created, updated, skipped, errors (with reasons)

---

## 5. PAYMENTS — GLOBAL & RESILIENT (P0)

### 5.1 Stripe Connect + Paddle (Replace Cashfree)

**Gap it fixes:** "Cashfree is India-only — I lose international clients" (Board: #1 killer, Monopoly: condition #4)

**What it does:**
- Settings → Payments → "Connect Stripe" (OAuth, 2 clicks) OR "Connect Paddle" (for EU/UK tax compliance)
- Supports: Cards, ACH, SEPA, Bacs, Apple Pay, Google Pay, Link
- **Automatic tax calculation** (Paddle) or **Stripe Tax** (opt-in)
- **Smart retries:** failed payment → retry day 1, 3, 7 → email freelancer + client each time
- **Partial deposits:** client can pay 50% now, 50% later (configurable per package)
- **Refunds:** one-click from dashboard (full or partial)
- **Payouts:** daily to bank (Stripe) or weekly (Paddle)

**User story:** As an editor with US/EU clients, I want them to pay in their currency via their preferred method, so I never lose a deal at payment.

**Acceptance criteria:**
- [ ] Stripe Connect onboarding completes in <3 minutes
- [ ] Paddle for EU/UK clients (VAT handled automatically)
- [ ] Failed payment retry logic configurable (max retries, interval)
- [ ] Freelancer sees: "Payment pending — retrying in 2 days" not "Failed"
- [ ] Client gets branded payment page (freelancer's logo, colors)
- [ ] Webhooks idempotent — duplicate events handled gracefully

---

### 5.2 Graceful Payment Failure UX

**Gap it fixes:** "What happens when payment integration fails?" (Panel: objection #6)

**What it does:**
- **Freelancer view:** Dashboard banner "⚠️ 2 payments need attention" → click → list with "Retry," "Contact client," "Mark as paid externally"
- **Client view:** Payment page shows "We couldn't process your payment. Click to try again, or use a different card." No error codes.
- **Email sequence (automatic):**
  - T+0: "Payment didn't go through — click to retry"
  - T+3 days: "Still pending — let us know if you need help"
  - T+7 days: "We'll pause the project until payment clears" (freelancer can disable)
- **Slack/Discord webhook** for freelancer notifications

**User story:** As an editor, I want failed payments to self-heal or be obvious to fix, so I don't discover a missing deposit weeks later.

**Acceptance criteria:**
- [ ] No "500 error" or technical jargon shown to client ever
- [ ] Freelancer can mark "Paid via Wise/bank transfer" — updates status instantly
- [ ] Retry button works without re-entering card details (Stripe PaymentMethod saved)
- [ ] All payment events in audit log (Settings → Audit Log)

---

## 6. VERTICAL FOCUS — VIDEO EDITOR ONLY (P0)

### 6.1 Cut Web Developer Workflows (V1)

**Gap it fixes:** "Two verticals = mediocre both" (Board: Monopoly PASS, Product FUND IF condition #1)

**What it does:**
- Remove: sprint tracking, GitHub integration, deployment workflows, code review
- Remove: "Web Developer" service role from onboarding
- Keep: packages, revisions, deliverables, Frame.io review, magic-link client review
- Code paths: `serviceRole === 'video-editor'` only
- Database: archive `web-developer` service pattern, keep for V2 branch

**User story:** As a video editor, I want every feature built for my workflow, not diluted for web developers.

**Acceptance criteria:**
- [ ] No web-dev UI visible anywhere (onboarding, dashboard, settings)
- [ ] Database migration: `serviceRole` enum = ['video-editor'] only
- [ ] API returns 400 for web-developer routes
- [ ] V2 branch created with web-dev code preserved

---

### 6.2 Video-Editor Primitives (Packages, Revisions, Deliverables)

**Gap it fixes:** "No tool has packages as first-class objects" (Competitors: only Workspace369/Cut CRM touch this)

**What it does:** Package Library (already in codebase) — enhance:
- **Package =** name, description, price, currency, deposit %, revisions, timeline, availability, terms, deliverables[], includedFeatures[], questions[], imageUrl, billingType (one-time/recurring), billingInterval
- **Revision tracking:** client requests revision → freelancer logs → counter decrements → auto-email at 1 revision left
- **Deliverable versioning:** v1, v2, v3... each with Frame.io link, file size, date, status
- **Package analytics:** which packages sent most, accepted most, avg close time

**User story:** As a video editor, I want my packages to be living objects that track revisions and versions automatically.

**Acceptance criteria:**
- [ ] Package creation wizard: 5 steps, <3 minutes
- [ ] Revision counter visible on project dashboard
- [ ] Deliverable history shows: version, Frame.io link, client feedback, date
- [ ] Package analytics update in real time
- [ ] Duplicate package button (for variations)

---

## 7. PRICING — TIERED BY REVENUE (P1)

### 7.1 Revenue-Based Tiers

**Gap it fixes:** "$29/mo too steep for early-career" (Panel: P017, P019; Board: pricing condition)

**What it does:**
| Plan | Monthly (Annual) | Best For | Limits |
|------|------------------|----------|--------|
| **Starter** | $19/mo ($15/mo annual) | ≤$50k ARR | 5 active clients, 3 packages, 10 proposals/mo, 1 seat |
| **Pro** | $39/mo ($32/mo annual) | ≤$150k ARR | Unlimited clients, unlimited packages, unlimited proposals, 1 seat |
| **Studio** | $79/mo ($65/mo annual) | ≤$500k ARR | 3 seats, team inbox, shared templates, analytics, 1 custom domain |
| **Agency** | $149/mo ($125/mo annual) | >$500k ARR | 10 seats, SSO, audit log, API access, dedicated support |

- **Auto-upgrade/downgrade:** system checks ARR quarterly (from paid proposals) → suggests plan change
- **No feature gating on core workflow** — limits are on volume/seats only
- **Annual = 2 months free** (effective 17% discount)

**User story:** As an early-career editor making $35k, I want a plan that fits my revenue, so I can grow into Pro.

**Acceptance criteria:**
- [ ] Pricing page shows revenue-based recommendation ("You're at $42k ARR → Starter fits")
- [ ] Upgrade/downgrade prorated instantly
- [ ] Starter limits enforced softly (warning, not hard block)
- [ ] Annual billing default on pricing page
- [ ] Grandfathering: existing users keep their price for 12 months

---

### 7.2 Opening Offer: First 100 Get 6 Months Free + Concierge

**Gap it fixes:** "Need proof before I pay" (Panel: trust, Board: guarantee condition)

**What it does:**
- Landing page banner: "First 100 editors: 6 months Pro free + Concierge Setup ($500 value)"
- Counter: "67/100 spots claimed"
- Requires: annual commitment after free period (cancel anytime during free period)
- Includes: Frame.io credit ($50) via partnership
- Expires: specific date or 100 signups, whichever first

**User story:** As a skeptical editor, I want a no-brainer offer to try the product seriously.

**Acceptance criteria:**
- [ ] Counter updates in real time
- [ ] Free period: 180 days from signup
- [ ] Cancel during free period → no charge, keep data
- [ ] Frame.io credit auto-applied on connect
- [ ] Terms clear: "After 6 months, $39/mo billed annually unless cancelled"

---

## 8. QUICK WINS — SHIP THIS WEEK (P0)

### 8.1 "Your Data, Always Yours" Copy Everywhere

**Gap it fixes:** Data hostage fear (Panel: P011, P013)

**What it does:** Add this exact copy in 4 places:
1. Pricing page footer: "🔓 Your data, always yours — one-click export to CSV/JSON anytime"
2. Settings → Billing: next to "Cancel subscription"
3. Onboarding email #1: "We don't lock you in. Export everything in 30 seconds."
4. Checkout page: "No vendor lock-in. Full data export included on all plans."

**Acceptance criteria:**
- [ ] Copy appears in all 4 locations
- [ ] Links to export feature (1.1) when clicked
- [ ] A/B test: measure trust metric (survey) before/after

---

### 8.2 Trust Badges on Landing Page

**Gap it fixes:** "No proof it works" (Board: Offers lens)

**What it does:** Above the fold on landing page:
- "5 editors • 2,840 hrs saved • $187k deposits collected" (from case studies)
- "60-day money-back guarantee — no questions"
- "Stripe + Paddle secured payments"
- "SOC 2 Type II certified" (when achieved; placeholder: "Security audit in progress")

**Acceptance criteria:**
- [ ] Badges visible above fold on mobile and desktop
- [ ] Clickable → scroll to relevant section (case studies, guarantee, security)
- [ ] Real numbers from case studies (1.3)

---

## 9. MEASUREMENT — KNOW IF IT WORKS (P1)

### 9.1 Activation Funnel Dashboard (Internal)

**Gap it fixes:** Board condition #15: "Instrument activation funnel from day one"

**What it does:** Internal admin dashboard (platform owner only):
| Metric | Target |
|--------|--------|
| Signup → Form Created | >60% |
| Form Created → First Inquiry | >40% |
| First Inquiry → Proposal Sent | >50% |
| Proposal Sent → Deposit Collected | >30% |
| Deposit Collected → Project Delivered | >80% |
| Day 7: % with signed proposal | >20% (Board condition) |
| Day 30: % with collected deposit | >15% |

- Cohort view by signup week
- Segment by: niche, plan, acquisition source
- Alert: if Day 7 proposal rate <20% → Slack alert to team

**User story:** As the founder, I want to see exactly where editors get stuck, so I can fix the product not the marketing.

**Acceptance criteria:**
- [ ] Dashboard updates hourly
- [ ] Cohort retention curves (week 1, 2, 3, 4)
- [ ] Drill-down: click cohort → see individual editors
- [ ] Export to CSV for board meetings

---

### 9.2 Editor Health Score (Per Account)

**Gap it fixes:** "Know who will churn before they do"

**What it does:** Each editor gets a health score (0-100) based on:
- Login frequency (30%)
- Proposals sent / month (25%)
- Deposit collection rate (25%)
- Feature adoption: packages, forms, AI, review (20%)

**Actions:**
- Score <40: automated email "Stuck? Book 15-min setup call"
- Score <20: founder personal email
- Score >80: "You're crushing it — want to be a case study?"

**Acceptance criteria:**
- [ ] Score updates daily
- [ ] Visible in admin dashboard + API for future in-app display
- [ ] Triggers tested: 5 editors in each band get intervention

---

## 10. PRIORITY SUMMARY

| Priority | Specs | Why |
|----------|-------|-----|
| **P0 — Launch Blockers** | 1.1, 1.2, 1.3, 2.1, 2.2, 2.3, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 5.1, 5.2, 6.1, 6.2, 7.2, 8.1, 8.2 | Directly fix top 3 pass reasons + board FUND IF conditions |
| **P1 — 30 Days Post-Launch** | 7.1, 9.1, 9.2 | Revenue optimization + measurement |
| **P2 — 90 Days** | Frame.io partnership deepening, API access, Agency plan features | Scale |

---

## 11. DEFINITION OF DONE (Launch Checklist)

Before public launch, every P0 spec must have:
- [ ] Code merged to `main`
- [ ] Tests pass (unit + integration)
- [ ] Deployed to staging → manual QA by 2 team members
- [ ] Deployed to production
- [ ] Analytics event firing (verify in Mixpanel/PostHog)
- [ ] Documentation updated (user-facing + internal)
- [ ] Support team trained (runbook written)
- [ ] Rollback plan documented (feature flag or migration revert)

---

**Next step:** Assign each spec to a developer, estimate effort (S/M/L), and sprint plan.