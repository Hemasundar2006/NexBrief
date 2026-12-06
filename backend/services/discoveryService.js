import { findPublicContact, isBusinessWebsite } from "./publicContactService.js";

const agentReachCommand = process.env.AGENT_REACH_COMMAND;

async function discoverWithAgentReach(query) {
  const { spawn } = await import("node:child_process");
  return new Promise((resolve, reject) => {
    const [command, ...args] = agentReachCommand.trim().split(/\s+/);
    const searchText = [query.category, query.keywords, query.platform, query.contentType, query.postingFrequency, query.serviceNeed, query.city, query.state, query.country].filter(Boolean).join(" ");
    const child = spawn(command, [...args, searchText, "--limit", String(Math.min(50, Math.max(20, query.limit * 2)))], { shell: false, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    let errorOutput = "";
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.stderr.on("data", (chunk) => { errorOutput += chunk; });
    const timer = setTimeout(() => { child.kill("SIGTERM"); reject(Object.assign(new Error("Agent-Reach timed out."), { code: "DISCOVERY_PROVIDER_TIMEOUT" })); }, 30000);
    child.on("error", (error) => { clearTimeout(timer); reject(Object.assign(new Error(error.code === "ENOENT" ? "Agent-Reach is not installed on this server or is not on PATH." : "Agent-Reach could not be started."), { code: "AGENT_REACH_START_FAILED", cause: error })); });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(Object.assign(new Error(errorOutput.trim() || "Agent-Reach returned an error."), { code: "DISCOVERY_PROVIDER_ERROR" }));
      try {
        const body = JSON.parse(output);
        if (body.ok === false) return reject(Object.assign(new Error(body.error?.message || "Business search failed."), { code: body.error?.code || "DISCOVERY_PROVIDER_ERROR" }));
        resolve(Array.isArray(body) ? body : body.businesses || body.items || []);
      }
      catch { reject(Object.assign(new Error("Agent-Reach returned invalid JSON."), { code: "DISCOVERY_PROVIDER_INVALID_RESPONSE" })); }
    });
  });
}

const categoryAliases = {
  dental: ["dentist", "dentistry"], dentist: ["dental", "dentistry"],
  gym: ["fitness"], fitness: ["gym"],
  restaurant: ["cafe", "eatery"], cafe: ["restaurant"],
};
const cityAliases = { bangalore: ["bengaluru", "banglore"], bengaluru: ["bangalore", "banglore"], banglore: ["bangalore", "bengaluru"] };

export function matchesDiscoveryQuery(business, query) {
  const text = [business.name, business.title, business.description, business.snippet, business.location, business.category, business.websiteUrl, business.url, business.link]
    .filter(Boolean).join(" ").toLowerCase();
  const categoryWords = query.category.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2 && !["the", "and", "near", "services", "service", "clinic", "clinics", "center", "centre"].includes(word));
  const categoryMatch = categoryWords.length === 0 || categoryWords.some((word) => [word, word.replace(/s$/, ""), ...(categoryAliases[word] || [])].some((term) => text.includes(term)));
  const city = String(query.city || "").trim().toLowerCase();
  const cityMatch = !city || [city, ...(cityAliases[city] || [])].some((term) => text.includes(term));
  return categoryMatch && cityMatch;
}

function normalizeBusinesses(source, query) {
  const businesses = (Array.isArray(source) ? source : [])
    .filter((business) => matchesDiscoveryQuery(business, query))
    .map((business) => {
      const text = [business.name, business.description, business.snippet, business.category, business.websiteUrl, business.url, business.link].filter(Boolean).join(' ').toLowerCase();
      const videoSignals = [
        text.includes('youtube') ? 'Active YouTube presence' : '',
        text.includes('podcast') ? 'Podcast content opportunity' : '',
        text.includes('instagram') || text.includes('reels') ? 'Short-form content opportunity' : '',
        query.platform ? `Target platform: ${query.platform}` : '',
      ].filter(Boolean);
      const webSignals = [
        !business.websiteUrl ? 'No website found' : '',
        Number(business.reviewCount || 0) > 50 ? 'Established public demand' : '',
        business.category ? `Service match: ${business.category}` : '',
      ].filter(Boolean);
      const signals = query.role === 'video-editor' ? videoSignals : webSignals;
      const suggestedService = query.role === 'video-editor'
        ? (query.serviceNeed || (text.includes('podcast') ? 'Podcast clips and short-form editing' : 'Short-form video editing'))
        : (query.serviceNeed || 'Website redesign and conversion improvements');
      const baseScore = query.role === 'video-editor' ? 58 + signals.length * 9 : 55 + signals.length * 8;
      return {
      providerId: String(business.providerId || business.id || business.url || business.link || ""),
      name: String(business.name || business.title || "").trim(),
      websiteUrl: business.websiteUrl || business.url || business.link ? String(business.websiteUrl || business.url || business.link) : undefined,
      googleMapsUrl: /^https:\/\/(?:www\.)?(?:google\.[a-z.]+\/maps\/|maps\.google\.[a-z.]+\/)/i.test(String(business.googleMapsUrl || business.mapsUrl || "")) ? String(business.googleMapsUrl || business.mapsUrl) : undefined,
      rating: business.rating != null && Number.isFinite(Number(business.rating)) && Number(business.rating) >= 0 && Number(business.rating) <= 5 ? Number(business.rating) : undefined,
      reviewCount: business.reviewCount != null && Number.isInteger(Number(business.reviewCount)) && Number(business.reviewCount) >= 0 ? Number(business.reviewCount) : undefined,
      address: business.address ? String(business.address) : undefined,
      openingStatus: business.openingStatus ? String(business.openingStatus) : undefined,
      location: business.location ? String(business.location) : undefined,
      category: business.category ? String(business.category) : "Public web result",
      publicContact: business.publicContact || {},
      role: query.role,
      suggestedService,
      opportunitySignals: signals,
      opportunityScore: Math.min(100, baseScore),
      scoreReason: signals.length ? signals.join(' · ') : `Matched your ${query.role === 'video-editor' ? 'video editing' : 'web development'} search criteria.`,
    }; })
    .filter((business) => business.name && business.providerId && isBusinessWebsite(business.websiteUrl));
  return [...new Map(businesses.map((business) => [business.providerId, business])).values()].slice(0, query.limit);
}

export async function discoverBusinesses(query) {
  if (agentReachCommand) {
    const businesses = normalizeBusinesses(await discoverWithAgentReach(query), query);
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(8, businesses.length) }, async () => {
      while (next < businesses.length) {
        const business = businesses[next++];
        business.publicContact = { ...business.publicContact, ...await findPublicContact(business.websiteUrl) };
      }
    }));
    return businesses;
  }
  const error = new Error("Agent-Reach is not configured. Set AGENT_REACH_COMMAND on the backend.");
  error.code = "AGENT_REACH_NOT_CONFIGURED";
  throw error;
}
