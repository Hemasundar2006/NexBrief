import { findPublicContact, isBusinessWebsite } from "./publicContactService.js";

const agentReachCommand = process.env.AGENT_REACH_COMMAND;

async function discoverWithAgentReach(query) {
  const { spawn } = await import("node:child_process");
  return new Promise((resolve, reject) => {
    const [command, ...args] = agentReachCommand.trim().split(/\s+/);
    const searchText = [query.category, query.keywords, query.city, query.state, query.country].filter(Boolean).join(" ");
    const child = spawn(command, [...args, searchText, "--limit", String(Math.min(query.limit, 50))], { shell: false, stdio: ["ignore", "pipe", "pipe"] });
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

function normalizeBusinesses(source, limit) {
  const businesses = (Array.isArray(source) ? source : [])
    .slice(0, limit)
    .map((business) => ({
      providerId: String(business.providerId || business.id || business.url || business.link || ""),
      name: String(business.name || business.title || "").trim(),
      websiteUrl: business.websiteUrl || business.url || business.link ? String(business.websiteUrl || business.url || business.link) : undefined,
      location: business.location ? String(business.location) : undefined,
      category: business.category ? String(business.category) : "Public web result",
      publicContact: business.publicContact || {},
    }))
    .filter((business) => business.name && business.providerId && isBusinessWebsite(business.websiteUrl));
  return [...new Map(businesses.map((business) => [business.providerId, business])).values()];
}

export async function discoverBusinesses(query) {
  if (agentReachCommand) {
    const businesses = normalizeBusinesses(await discoverWithAgentReach(query), query.limit);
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
