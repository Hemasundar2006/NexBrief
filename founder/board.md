# NexBrief — Board Summary

## Vote
**2 FUND IF, 1 PASS** | Average score: **5.3/10**

| Lens | Score | Vote |
|------|-------|------|
| Offers | 6/10 | FUND IF |
| Monopoly | 4/10 | PASS |
| Product | 6/10 | FUND IF |

---

## Shared Risks (raised by ≥2 members)

1. **No proof / perceived likelihood near zero** (Offers, Product)
   - No case studies, testimonials, launched product, or public pricing
   - Freelancers have been burned by "CRM for creatives" tools before (Bonsai, HoneyBook, Dubsado)
   - Without social proof, the offer feels like vaporware

2. **High switching costs / behavior change required** (Offers, Product)
   - Freelancer must: create account → set up forms → embed/link everywhere → retrain muscle memory → send clients to portal
   - Time-to-value must be days, not weeks
   - If first 2 weeks don't deliver a visible win (signed proposal, collected deposit), they churn

3. **Payment infrastructure is a single point of failure** (Offers, Monopoly)
   - Cashfree is India-only but branding is global (nexbrief.com)
   - No Stripe/Paddle/Lemon Squeezy integration for international payments
   - Either India-only (tiny TAM) or lose non-Indian deals at payment moment

4. **Trying to serve two verticals simultaneously** (Monopoly, Product)
   - Video editors (packages, reels, revisions) vs. web developers (sprints, milestones, deployments) need fundamentally different primitives
   - "Service-role scoped views" in code but single `VideoFormEditor`/`VideoPackageLibrary` alongside generic routes
   - No clear expansion path from wedge to monopoly-scale market

---

## Merged Conditions Checklist

| # | Condition | Source Lens | Status |
|---|-----------|-------------|--------|
| 1 | Launch with 5 documented case studies (video testimonials) showing MRR before/after, time saved, deals closed | Offers | ⬜ |
| 2 | Stripe + Paddle integrated before public launch (global payments or India-only positioning) | Offers, Monopoly | ⬜ |
| 3 | Onboarding flow guarantees first signed proposal within 48 hours (template pack pre-loaded, AI drafts from inquiry data) | Offers | ⬜ |
| 4 | Public pricing page with clear value anchoring ("Pro: $49/mo — saves 10 hrs/week = $2,000/mo at your rate") | Offers | ⬜ |
| 5 | Guarantee program: "Close 2+ deals in 60 days or full refund + $100" | Offers | ⬜ |
| 6 | Client-side magic link (no login) for portal | Offers | ⬜ |
| 7 | Weekly cohort tracking: % signups with signed proposal by day 7/14/30 (day-7 < 20% = stop marketing, fix onboarding) | Offers | ⬜ |
| 8 | Demonstrate viral coefficient > 0.3 (30% of clients generate referral) within 6 months with 50+ active freelancers | Monopoly | ⬜ |
| 9 | Ship proprietary, hard-to-copy AI feature (e.g., learns tone/pricing from past proposals, generates ready-to-send proposals with 90%+ acceptance) | Monopoly | ⬜ |
| 10 | Articulate and begin executing Phase 2 market (video editors → creative agencies → marketing agencies) with named first customer in adjacent vertical | Monopoly | ⬜ |
| 11 | Pick one vertical for V1 (video editors, given package library exists). Cut web developer workflows entirely. Revisit in V2. | Product | ⬜ |
| 12 | Define the "happy path" end-to-end for that vertical: form → inquiry → proposal → deposit → project → review. Cut everything not on this path. | Product | ⬜ |
| 13 | Design failure states for each external dependency (payments, AI, file upload, email). Product must feel reliable even when vendors aren't. | Product | ⬜ |
| 14 | Ship a one-sentence value prop: "NexBrief lets video editors send branded proposals and collect deposits in minutes, not hours." Validate with 10 target users. | Product | ⬜ |
| 15 | Instrument activation funnel from day one: form created → first inquiry → first proposal → first deposit → first project delivered. | Product | ⬜ |

---

## Strongest Version of This Business

**NexBrief is the operating system for freelance video editors to turn inquiries into paid projects — end-to-end, in one tool.**

The board sees a coherent end-to-end vision that mirrors how video editors actually work: form → lead → proposal → payment → project → invoice → review. The viral inquiry form loop is a genuine distribution advantage if executed. Service-specific workflows (video packages with pricing, deliverables, revisions) show real understanding of the buyer's mental model. AI drafts embedded in the proposal builder (not a separate chat) is the right UX pattern.

**But this only works if you pick one vertical and nail it.** The current codebase tries to serve video editors AND web developers with a single architecture — that dilutes focus and guarantees mediocrity for both. Video editors have the clearer wedge: packages are already modeled, the library exists, the pain is acute (reel packages, wedding highlights, weekly content). Web developers need fundamentally different primitives (GitHub integration, sprint tracking, deployment workflows) that don't share infrastructure.

**The path to fundability:**
1. **Cut web developers entirely for V1.** Ship the video editor happy path with zero configuration required.
2. **Prove the viral loop** with 50 active freelancers generating referrals.
3. **Solve global payments** — Stripe Connect before any non-India revenue.
4. **Build the guarantee** into the business model, not as marketing copy.
5. **Measure activation weekly** and stop everything if day-7 proposal rate is <20%.

The board disagrees on whether this can be a monopoly (Monopoly lens: PASS — no 10x tech, unproven viral loop, no expansion path). But both Offers and Product lenses see a fundable business *if* the conditions above are met. The difference is execution, not vision.

---

## Next Steps
1. **`/founder-competitors`** — Map HoneyBook, Dubsado, Bonsai, Pipedrive, and vertical video tools to find the gap
2. **`/founder-consumer`** — Put the video-editor value prop in front of 100 simulated buyers to validate demand and price sensitivity
3. **`/founder-cfo`** — Build unit economics with real numbers (variable cost per proposal sent, fixed monthly, startup spend, ramp)