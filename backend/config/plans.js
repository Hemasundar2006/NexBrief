// Prices live on the server.  The values below are intentionally sandbox-safe
// until production pricing is approved; override them with environment values.
const amount = (key, fallback = 1) => {
  const value = Number(process.env[key]);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
};

export const planCatalog = {
  free: {
    id: "free", name: "Free", monthlyAmount: 0, yearlyAmount: 0, currency: "INR",
    limits: { discoveries: 20, audits: 5, outreach: 10, aiQualifications: 10, storedLeads: 20, clients: 5, proposals: 5, activeProjects: 2, tasks: 50, storageBytes: 262144000, portals: 1, invoices: 5, reviews: 5 },
    features: ["Public enquiry form for web and video clients", "Up to 20 saved leads · form enquiries count toward this limit", "10 AI outreach drafts per month", "10 AI lead qualifications per month", "5 website checks per month"],
  },
  pro: {
    id: "pro", name: "Pro", monthlyAmount: amount("CASHFREE_PRO_MONTHLY_AMOUNT", 99),
    yearlyAmount: amount("CASHFREE_PRO_YEARLY_AMOUNT", 1100), currency: "INR",
    limits: { discoveries: 500, audits: 100, outreach: 200, aiQualifications: 200, storedLeads: 1000, clients: 30, proposals: 30, activeProjects: 10, tasks: 300, storageBytes: 2147483648, portals: 10, invoices: 50, reviews: 30 },
    features: ["Public enquiry form for web and video clients", "1,000 saved leads · form enquiries count toward this limit", "200 AI outreach drafts per month", "200 AI lead qualifications per month", "100 website checks per month"],
  },
  plus: {
    id: "plus", name: "Plus", monthlyAmount: amount("CASHFREE_PLUS_MONTHLY_AMOUNT", 199),
    yearlyAmount: amount("CASHFREE_PLUS_YEARLY_AMOUNT", 2300), currency: "INR",
    limits: { discoveries: 2000, audits: 500, outreach: 1000, aiQualifications: 1000, storedLeads: 5000, clients:  null, proposals: null, activeProjects: null, tasks: null, storageBytes: 10737418240, portals: null, invoices: null, reviews: null },
    features: ["Public enquiry form for web and video clients", "5,000 saved leads · form enquiries count toward this limit", "1,000 AI outreach drafts per month", "1,000 AI lead qualifications per month", "Unlimited projects and proposals"],
  },
};

export const plans = Object.fromEntries(
  Object.entries(planCatalog).map(([key, value]) => [key, value.limits]),
);

export const quotaFeature = {
  discoveries: "discoveries",
  audits: "audits",
  outreach: "outreach",
};

export function getPlan(planId, billingCycle = "MONTHLY") {
  const plan = planCatalog[String(planId || "").toLowerCase()];
  if (!plan) return null;
  const cycle = String(billingCycle).toUpperCase() === "YEARLY" ? "YEARLY" : "MONTHLY";
  return { ...plan, billingCycle: cycle, amount: cycle === "YEARLY" ? plan.yearlyAmount : plan.monthlyAmount };
}
export function effectiveWorkspacePlan(workspace) {
  if (workspace?.subscriptionId && workspace.expiresAt && new Date(workspace.expiresAt) <= new Date()) return "free";
  return workspace?.plan || "free";
}

export function publicPlans() {
  return Object.values(planCatalog).map(({ limits, ...plan }) => ({ ...plan, features: plan.features, limits }));
}
