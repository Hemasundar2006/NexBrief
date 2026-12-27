import { findPublicContact, isBusinessWebsite } from "./publicContactService.js";

// Catalyst bundles Agent-Reach under backend/.agent-bin during AppSail
// predeploy. Keep an environment override for other hosting providers.
const agentReachCommand = process.env.AGENT_REACH_COMMAND || "backend/.agent-bin/agent-reach";

function splitCommand(value) {
  const parts = String(value || "").match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
  return parts.map((part) => part.replace(/^(?:"([\s\S]*)"|'([\s\S]*)')$/, (_, doubleQuoted, singleQuoted) => doubleQuoted ?? singleQuoted));
}

const agentReachChannels = new Set(["web", "youtube", "instagram", "facebook", "linkedin", "reddit", "twitter", "github", "bilibili", "v2ex"]);

function searchRoute(query, configuredArgs) {
  // Keep an explicitly configured channel/action. Otherwise invoke the CLI's
  // documented `agent-reach <channel> search <query>` interface.
  const routeIndex = configuredArgs.findIndex((arg, index) => agentReachChannels.has(String(arg).toLowerCase()) && String(configuredArgs[index + 1] || "").toLowerCase() === "search");
  if (routeIndex >= 0) return { beforeQuery: configuredArgs.slice(0, routeIndex + 2), afterQuery: configuredArgs.slice(routeIndex + 2) };

  const partialChannelIndex = configuredArgs.findIndex((arg) => agentReachChannels.has(String(arg).toLowerCase()));
  const platform = String(query.platform || "").toLowerCase();
  let channel = "web";
  if (query.role === "video-editor") {
    if (platform.includes("youtube")) channel = "youtube";
    else if (platform.includes("instagram")) channel = "instagram";
    else if (platform.includes("facebook")) channel = "facebook";
    // Agent-Reach does not expose a creator-search channel for TikTok or
    // LinkedIn, so those searches use public web results.
  }
  const route = [channel, "search"];
  if (partialChannelIndex >= 0) {
    return { beforeQuery: [...configuredArgs.slice(0, partialChannelIndex), ...route], afterQuery: configuredArgs.slice(partialChannelIndex + 1) };
  }
  return { beforeQuery: [...configuredArgs, ...route], afterQuery: [] };
}

function discoverySearchText(query) {
  const location = [query.city, query.state, query.country].filter(Boolean).join(", ");
  if (query.searchMode === "portfolio") {
    const portfolio = [query.portfolioSummary, query.keywords, query.portfolioUrl].filter(Boolean).join(" | ");
    const target = query.category || "businesses, brands, creators, and teams";
    const need = query.serviceNeed || "work related to the portfolio capabilities";
    return `Find potential customers for a freelance ${query.role === "video-editor" ? "video editor" : "web developer"}: ${target} in or near ${location}. Match them to this portfolio and experience: ${portfolio}. Service to offer: ${need}. Return businesses or people who could realistically buy this work. Exclude freelancers and agencies offering the same service. Return their public profile or business website URLs.`;
  }
  if (query.role === "video-editor") {
    const format = query.contentType ? `who publish ${query.contentType}` : "who regularly publish video content";
    const platform = query.platform ? `on ${query.platform}` : "on public social or video platforms";
    const niche = query.category || "creators, podcasters, brands, and local businesses";
    const offer = query.serviceNeed ? `Potential need: ${query.serviceNeed}` : "Potential need: outsourced video editing, clips, captions, or repurposing";
    return `Find potential customers for a freelance video editor: ${niche} in or near ${location}, ${format} ${platform}. ${offer}. Return people or businesses that publish content and could buy editing help. Exclude video editors, editing agencies, post-production providers, and other editing-service vendors. Return their public profile or business website URLs.`;
  }
  return [query.category, query.keywords, query.serviceNeed, query.city, query.state, query.country].filter(Boolean).join(" ");
}

function portfolioTerms(query) {
  if (query.searchMode !== "portfolio") return [];
  return [query.portfolioSummary, query.keywords, query.serviceNeed]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .split(/[^a-z0-9+#.-]+/)
    .map(term => term.replace(/^\.+|\.+$/g, ""))
    .filter(term => term.length >= 3 && !new Set(["the", "and", "for", "with", "from", "your", "this", "that", "work", "project", "portfolio", "experience", "website", "business", "service"]).has(term));
}

async function discoverWithAgentReach(query) {
  const { spawn } = await import("node:child_process");
  return new Promise((resolve, reject) => {
    const [command, ...configuredArgs] = splitCommand(agentReachCommand);
    if (!command) return reject(Object.assign(new Error("Set AGENT_REACH_COMMAND to the Agent-Reach executable on the backend."), { code: "AGENT_REACH_NOT_CONFIGURED" }));
    const { beforeQuery, afterQuery } = searchRoute(query, configuredArgs);
    const searchText = discoverySearchText(query);
    const child = spawn(command, [...beforeQuery, searchText, ...afterQuery, "--limit", String(Math.min(50, Math.max(20, query.limit * 2)))], { shell: false, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    let errorOutput = "";
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.stderr.on("data", (chunk) => { errorOutput += chunk; });
    const timer = setTimeout(() => { child.kill("SIGTERM"); reject(Object.assign(new Error("Agent-Reach timed out."), { code: "DISCOVERY_PROVIDER_TIMEOUT" })); }, 60000);
    child.on("error", (error) => { clearTimeout(timer); reject(Object.assign(new Error(error.code === "ENOENT" ? "Agent-Reach is not installed on this server or is not on PATH." : "Agent-Reach could not be started."), { code: "AGENT_REACH_START_FAILED", cause: error })); });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(Object.assign(new Error(errorOutput.trim() || "Agent-Reach returned an error."), { code: "DISCOVERY_PROVIDER_ERROR" }));
      try {
        const body = JSON.parse(output);
        if (body.ok === false) return reject(Object.assign(new Error(body.error?.message || body.error?.hint || "Agent-Reach search failed."), { code: body.error?.code || "DISCOVERY_PROVIDER_ERROR" }));
        resolve(Array.isArray(body) ? body : body.businesses || body.items || []);
      } catch { reject(Object.assign(new Error("Agent-Reach returned invalid JSON."), { code: "DISCOVERY_PROVIDER_INVALID_RESPONSE" })); }
    });
  });
}

const categoryAliases = {
  dental: ["dentist", "dentistry"], dentist: ["dental", "dentistry"],
  gym: ["fitness"], fitness: ["gym"],
  restaurant: ["cafe", "eatery"], cafe: ["restaurant"],
};
const cityAliases = { bangalore: ["bengaluru", "banglore"], bengaluru: ["bangalore", "banglore"], banglore: ["bangalore", "bengaluru"] };
const creatorProfileHosts = new Set(["youtube.com", "youtu.be", "instagram.com", "tiktok.com", "linkedin.com", "facebook.com", "vimeo.com", "twitch.tv", "x.com", "twitter.com", "threads.net"]);
const editingProviderPattern = /\b(?:freelance|professional|experienced|certified)\s+video\s+editor\b|\bvideo\s+editing\s+(?:service|services|agency|studio|company)\b|\bpost[- ]production\s+(?:service|services|agency|studio|company)\b|\bediting\s+agency\b|\b(?:i|we)\s+(?:offer|provide|speciali[sz]e in)\s+(?:professional\s+)?video editing\b|\bvideo editor for hire\b/i;

function normalizeUrl(input) {
  const value = String(input || "").trim();
  if (!value) return "";
  try { return new URL(value.includes("://") ? value : `https://${value}`).toString(); } catch { return ""; }
}

function isPublicCreatorProfile(input) {
  try {
    const url = new URL(input);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    return url.protocol === "https:" && !url.port && !url.username && !url.password && url.pathname.length > 1 && [...creatorProfileHosts].some((domain) => host === domain || host.endsWith(`.${domain}`));
  } catch { return false; }
}

function isEditingServiceProvider(business) {
  const raw = business.raw && typeof business.raw === "object" ? business.raw : {};
  const author = business.author && typeof business.author === "object" ? business.author : raw.author && typeof raw.author === "object" ? raw.author : {};
  // Use profile/business descriptors rather than post titles, which may
  // mention editing as a topic even when the account is a potential client.
  const providerRole = [business.profession, business.category, business.businessType, business.business_type, raw.profession, raw.category, raw.business_type]
    .filter((value) => typeof value === "string").join(" ");
  if (/\bvideo\s+editor\b|\bvideo\s+editing\b/i.test(providerRole)) return true;
  const providerDescription = [business.service, business.services, business.description,
    business.bio, business.snippet, author.description, author.bio,
    raw.service, raw.services, raw.description, raw.bio,
  ].filter((value) => typeof value === "string").join(" ");
  return editingProviderPattern.test(providerDescription);
}

export function matchesDiscoveryQuery(business, query) {
  // Agent-Reach results generally contain a title, URL and author, but do not
  // provide structured location/platform/content fields. Those are upstream
  // search terms; requiring exact matches in snippets was dropping creators.
  if (query.role === "video-editor") return true;
  const text = [business.name, business.title, business.description, business.snippet, business.location, business.category, business.websiteUrl, business.profileUrl, business.channelUrl, business.socialUrl, business.url, business.link]
    .filter(Boolean).join(" ").toLowerCase();
  const categoryWords = String(query.category || "").toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2 && !["the", "and", "near", "services", "service", "clinic", "clinics", "center", "centre"].includes(word));
  const categoryMatch = categoryWords.length === 0 || categoryWords.some((word) => [word, word.replace(/s$/, ""), ...(categoryAliases[word] || [])].some((term) => text.includes(term)));
  const city = String(query.city || "").trim().toLowerCase();
  const cityMatch = !city || [city, ...(cityAliases[city] || [])].some((term) => text.includes(term));
  if (query.searchMode === "portfolio") {
    const terms = portfolioTerms(query);
    const portfolioMatch = terms.length === 0 || terms.some(term => text.includes(term));
    return cityMatch && (categoryMatch || portfolioMatch);
  }
  return categoryMatch && cityMatch;
}

function normalizeBusinesses(source, query) {
  const businesses = (Array.isArray(source) ? source : [])
    .filter((business) => business && typeof business === "object" && matchesDiscoveryQuery(business, query))
    .filter((business) => query.role !== "video-editor" || !isEditingServiceProvider(business))
    .map((business) => {
      const raw = business.raw && typeof business.raw === "object" ? business.raw : {};
      const channel = business.channel && typeof business.channel === "object" ? business.channel : raw.channel && typeof raw.channel === "object" ? raw.channel : {};
      const author = business.author && typeof business.author === "object" ? business.author : raw.author && typeof raw.author === "object" ? raw.author : {};
      const firstValue = (...values) => values.find((value) => typeof value === "string" && value.trim())?.trim();
      const profileUrl = normalizeUrl(firstValue(
        business.websiteUrl, business.website_url, business.profileUrl, business.profile_url,
        business.channelUrl, business.channel_url, business.authorUrl, business.author_url,
        business.userUrl, business.user_url, business.socialUrl, business.social_url,
        channel.url, channel.profile_url, channel.channel_url, author.url, author.profile_url,
        raw.profile_url, raw.channel_url, raw.author_url, business.url, business.link,
      ));
      const creatorName = query.role === "video-editor"
        ? firstValue(business.creatorName, business.creator_name, channel.name, channel.title, author.name, author.title, typeof business.author === "string" ? business.author : "", raw.creator_name, raw.channel_name, raw.author_name)
        : "";
      const name = firstValue(business.name, creatorName, business.title, raw.name, raw.title, business.display_name, business.username);
      const description = firstValue(business.description, business.snippet, business.text, business.content, raw.description, raw.snippet, raw.text);
      const category = firstValue(business.category, business.type, raw.category, raw.type);
      const location = firstValue(business.location, business.address, raw.location, raw.address);
      const text = [name, description, category, profileUrl].filter(Boolean).join(" ").toLowerCase();
      const videoSignals = [
        /youtube|youtu\.be/.test(text) ? "Active YouTube presence" : "",
        /podcast/.test(text) ? "Podcast content opportunity" : "",
        /instagram|reels|shorts/.test(text) ? "Short-form content opportunity" : "",
        query.platform ? `Target platform: ${query.platform}` : "",
      ].filter(Boolean);
      const webSignals = [
        !profileUrl ? "No website found" : "",
        Number(business.reviewCount || raw.review_count || 0) > 50 ? "Established public demand" : "",
        category ? `Service match: ${category}` : "",
      ].filter(Boolean);
      const signals = query.role === "video-editor" ? videoSignals : webSignals;
      const matchedPortfolioTerms = portfolioTerms(query).filter(term => text.includes(term)).slice(0, 4);
      if (query.searchMode === "portfolio") {
        signals.push(matchedPortfolioTerms.length
          ? `Portfolio match: ${matchedPortfolioTerms.join(", ")}`
          : "Matched the portfolio search brief");
      }
      const suggestedService = query.role === "video-editor"
        ? (query.serviceNeed || (/podcast/.test(text) ? "Podcast clips and short-form editing" : "Video editing and content repurposing"))
        : (query.serviceNeed || "Website redesign and conversion improvements");
      const sourceContact = business.publicContact || business.public_contact || raw.publicContact || raw.public_contact || {};
      const emailCandidate = String(sourceContact.email || business.email || business.contactEmail || business.contact_email || raw.email || "").trim();
      const phoneCandidate = String(sourceContact.phone || business.phone || business.contactPhone || business.contact_phone || raw.phone || "").trim();
      const sourceUrl = profileUrl || String(business.sourceUrl || raw.sourceUrl || "").trim();
      const sourceIsHttps = /^https:\/\//i.test(sourceUrl);
      const opportunityType = /\b(hiring|looking for|need(?:s)?|seeking|project|open brief|collaborat(?:e|ion))\b/i.test(text)
        ? "open-opportunity"
        : "cold-prospect";
      const publicContact = {
        ...( /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailCandidate) ? { email: emailCandidate, ...(sourceIsHttps ? { emailSourceUrl: sourceContact.emailSourceUrl || sourceUrl } : {}) } : {} ),
        ...( /^[+\d][\d\s().-]{6,24}$/.test(phoneCandidate) && phoneCandidate.replace(/\D/g, "").length >= 7 ? { phone: phoneCandidate, ...(sourceIsHttps ? { phoneSourceUrl: sourceContact.phoneSourceUrl || sourceUrl } : {}) } : {} ),
        ...(sourceContact.contactFormUrl ? { contactFormUrl: String(sourceContact.contactFormUrl) } : {}),
      };
      if (query.role === "video-editor" && query.contentType && text.includes(String(query.contentType).toLowerCase().split(" ")[0])) videoSignals.push(`Content fit: ${query.contentType}`);
      const mapsUrl = business.googleMapsUrl || business.mapsUrl || raw.google_maps_url || raw.maps_url || "";
      return {
        providerId: String(business.providerId || business.provider_id || business.id || raw.id || profileUrl || ""),
        name: String(name || "").trim(),
        websiteUrl: profileUrl || undefined,
        googleMapsUrl: /^https:\/\/(?:www\.)?(?:google\.[a-z.]+\/maps\/|maps\.google\.[a-z.]+\/)/i.test(String(mapsUrl)) ? String(mapsUrl) : undefined,
        rating: business.rating != null && Number.isFinite(Number(business.rating)) && Number(business.rating) >= 0 && Number(business.rating) <= 5 ? Number(business.rating) : undefined,
        reviewCount: business.reviewCount != null && Number.isInteger(Number(business.reviewCount)) && Number(business.reviewCount) >= 0 ? Number(business.reviewCount) : undefined,
        address: business.address || raw.address ? String(business.address || raw.address) : undefined,
        openingStatus: business.openingStatus ? String(business.openingStatus) : undefined,
        location: location ? String(location) : undefined,
        category: category ? String(category) : query.role === "video-editor" ? "Potential editing client" : "Public web result",
        publicContact,
        role: query.role,
        suggestedService,
        opportunitySignals: signals,
        opportunityScore: Math.min(100, query.searchMode === "portfolio"
          ? 58 + matchedPortfolioTerms.length * 10 + signals.length * 5
          : query.role === "video-editor" ? 58 + signals.length * 9 : 55 + signals.length * 8),
        scoreReason: signals.length ? signals.join(" · ") : `Matched your ${query.role === "video-editor" ? "video editing" : "web development"} search criteria.`,
        opportunityType,
        sourceConfidence: sourceIsHttps ? "high" : "low",
        verifiedAt: new Date(),
        nextAction: opportunityType === "open-opportunity" ? "Review the source and prepare a relevant message." : "Review the public source before deciding whether to save.",
      };
    })
    .filter((business) => business.name && business.providerId && (isBusinessWebsite(business.websiteUrl) || (query.role === "video-editor" && isPublicCreatorProfile(business.websiteUrl))));
  return [...new Map(businesses.map((business) => [business.providerId, business])).values()].slice(0, query.limit);
}

export async function discoverBusinesses(query) {
  if (agentReachCommand) {
    const businesses = normalizeBusinesses(await discoverWithAgentReach(query), query);
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(8, businesses.length) }, async () => {
      while (next < businesses.length) {
        const business = businesses[next++];
        business.publicContact = {
          ...business.publicContact,
          ...await findPublicContact(business.websiteUrl, { allowCreatorProfile: query.role === "video-editor" }),
        };
      }
    }));
    return businesses;
  }
  const error = new Error("Agent-Reach is not configured. Set AGENT_REACH_COMMAND on the backend.");
  error.code = "AGENT_REACH_NOT_CONFIGURED";
  throw error;
}
