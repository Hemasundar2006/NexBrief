const providerUrl = process.env.BUSINESS_DISCOVERY_PROVIDER_URL;
const providerToken = process.env.BUSINESS_DISCOVERY_PROVIDER_TOKEN;
const agentReachCommand = process.env.AGENT_REACH_COMMAND;

async function discoverWithAgentReach(query) {
  const { spawn } = await import("node:child_process");
  return new Promise((resolve, reject) => {
    const [command, ...args] = agentReachCommand.trim().split(/\s+/);
    const child = spawn(command, args, { shell: false, stdio: ["pipe", "pipe", "pipe"] });
    let output = "";
    let errorOutput = "";
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.stderr.on("data", (chunk) => { errorOutput += chunk; });
    const timer = setTimeout(() => { child.kill("SIGTERM"); reject(Object.assign(new Error("Agent-Reach timed out."), { code: "DISCOVERY_PROVIDER_TIMEOUT" })); }, 30000);
    child.on("error", (error) => { clearTimeout(timer); reject(Object.assign(new Error("Agent-Reach could not be started."), { code: "DISCOVERY_PROVIDER_ERROR", cause: error })); });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(Object.assign(new Error(errorOutput.trim() || "Agent-Reach returned an error."), { code: "DISCOVERY_PROVIDER_ERROR" }));
      try { const body = JSON.parse(output); resolve(Array.isArray(body) ? body : body.businesses); }
      catch { reject(Object.assign(new Error("Agent-Reach returned invalid JSON."), { code: "DISCOVERY_PROVIDER_INVALID_RESPONSE" })); }
    });
    child.stdin.end(JSON.stringify(query));
  });
}

function normalizeBusinesses(source, limit) {
  return (Array.isArray(source) ? source : [])
    .slice(0, limit)
    .map((business) => ({
      providerId: String(business.providerId || business.id || ""),
      name: String(business.name || "").trim(),
      websiteUrl: business.websiteUrl ? String(business.websiteUrl) : undefined,
      location: business.location ? String(business.location) : undefined,
      category: business.category ? String(business.category) : undefined,
      publicContact: business.publicContact || {},
    }))
    .filter((business) => business.name && business.providerId);
}

export async function discoverBusinesses(query) {
  if (agentReachCommand) return normalizeBusinesses(await discoverWithAgentReach(query), query.limit);
  if (!providerUrl || !providerToken) {
    const error = new Error(
      "A compliant business-data provider is not configured. No businesses were created.",
    );
    error.code = "DISCOVERY_PROVIDER_NOT_CONFIGURED";
    throw error;
  }
  const response = await fetch(providerUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${providerToken}`,
    },
    body: JSON.stringify(query),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const error = new Error(`Business provider returned ${response.status}.`);
    error.code = "DISCOVERY_PROVIDER_ERROR";
    throw error;
  }
  const body = await response.json();
  if (!Array.isArray(body.businesses)) {
    const error = new Error("Business provider response was invalid.");
    error.code = "DISCOVERY_PROVIDER_INVALID_RESPONSE";
    throw error;
  }
  return normalizeBusinesses(body.businesses, query.limit);
}
