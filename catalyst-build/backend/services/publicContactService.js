import { lookup } from "node:dns/promises";
import https from "node:https";
import { BlockList, isIP } from "node:net";

const blocked = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10],
  ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 4],
  ["240.0.0.0", 4],
]) blocked.addSubnet(address, prefix, "ipv4");
for (const [address, prefix] of [
  ["::", 128], ["::1", 128], ["fc00::", 7], ["fe80::", 10],
  ["ff00::", 8],
]) blocked.addSubnet(address, prefix, "ipv6");

const directoryHosts = new Set(["practo.com", "lybrate.com", "exa.ai", "justdial.com", "sulekha.com", "yelp.com", "google.com", "facebook.com", "instagram.com", "linkedin.com", "fitpass.co.in", "lbb.in"]);
const creatorProfileHosts = new Set(["youtube.com", "youtu.be", "instagram.com", "tiktok.com", "linkedin.com", "facebook.com", "vimeo.com", "twitch.tv", "x.com", "twitter.com", "threads.net"]);

function isHostOf(url, domains) {
  const host = url.hostname.toLowerCase();
  return [...domains].some((domain) => host === domain || host.endsWith(`.${domain}`));
}

function siteUrl(input, { allowCreatorProfile = false } = {}) {
  const url = new URL(input);
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || url.port || url.username || url.password || isIP(host.replace(/^\[|\]$/g, "")) || !host.includes(".") || host.endsWith(".local") || host.endsWith(".internal")) throw new Error("Unsafe website URL");
  if (isHostOf(url, directoryHosts) && !(allowCreatorProfile && isHostOf(url, creatorProfileHosts))) throw new Error("Directory page, not a business website");
  return url;
}

export function choosePublicAddress(addresses) {
  if (!addresses.length || addresses.some(({ address, family }) => (family === 6 && address.toLowerCase().startsWith("::ffff:")) || blocked.check(address, family === 6 ? "ipv6" : "ipv4"))) throw new Error("Private network address");
  return addresses.find(({ family }) => family === 4) || addresses[0];
}

async function publicLookup(host, options, callback) {
  try {
    const addresses = await lookup(host, { all: true });
    const selected = choosePublicAddress(addresses);
    if (options?.all) callback(null, [selected]);
    else callback(null, selected.address, selected.family);
  } catch (error) { callback(error); }
}

function readPage(url, redirects = 0, options = {}) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, {
      lookup: publicLookup,
      timeout: 5000,
      headers: { "user-agent": "NexBriefPublicContact/1.0", accept: "text/html" },
    }, (response) => {
      if (response.statusCode >= 300 && response.statusCode < 400) {
        response.resume();
        const location = response.headers.location;
        if (!location) return resolve("");
        let next;
        try { next = new URL(location, url); } catch { return resolve(""); }
        // Only follow redirects between the www and apex versions of this site.
        if (redirects >= 2 || next.hostname.replace(/^www\./, "") !== url.hostname.replace(/^www\./, "")) return resolve("");
        try { siteUrl(next, options); } catch { return resolve(""); }
        return readPage(next, redirects + 1, options).then(resolve, reject);
      }
      if (response.statusCode !== 200 || !String(response.headers["content-type"] || "").toLowerCase().includes("text/html")) {
        response.resume(); return resolve("");
      }
      let html = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => {
        html += chunk;
        if (html.length >= 500_000) { response.destroy(); resolve(html.slice(0, 500_000)); }
      });
      response.on("end", () => resolve(html));
      response.on("error", reject);
    });
    request.on("timeout", () => request.destroy(new Error("Website timed out")));
    request.on("error", reject);
  });
}

function decode(value) {
  return value.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&commat;/gi, "@").replace(/&amp;/gi, "&");
}

export function extractPublicContact(html) {
  const source = decode(html || "");
  const plain = source.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ");
  const emails = [...source.matchAll(/mailto:([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/gi), ...plain.matchAll(/\b([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})\b/gi)]
    .map((match) => match[1]).filter((value) => !/^(no-?reply|support@wix|example@)/i.test(value));
  const phones = [...source.matchAll(/tel:([+\d][\d\s().-]{7,25})/gi), ...plain.matchAll(/(?:phone|mobile|contact|whatsapp|call|tel)\s*[:\-]?\s*((?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?){2,4}\d{3,5})/gi)]
    .map((match) => match[1] || match[0]).map((value) => value.trim())
    .filter((value) => { const digits = value.replace(/\D/g, ""); return digits.length >= 10 && digits.length <= 15; });
  return { ...(emails[0] ? { email: emails[0] } : {}), ...(phones[0] ? { phone: phones[0] } : {}) };
}

export async function findPublicContact(websiteUrl, options = {}) {
  let url;
  try { url = siteUrl(websiteUrl, options); } catch { return {}; }
  try {
    const home = await readPage(url, 0, options);
    const creatorProfile = Boolean(options.allowCreatorProfile && isHostOf(url, creatorProfileHosts));
    const candidates = [...home.matchAll(/href=["']([^"']+)["']/gi)]
      .map(match => match[1]).filter(path => /(?:contact|about|reach-us|get-in-touch)/i.test(path));
    // Social/profile pages are useful sources, but their links often leave the
    // profile host. Check only the public profile itself to avoid crawling
    // unrelated pages or collecting private data.
    const pages = [url];
    if (creatorProfile) {
      const found = extractPublicContact(home);
      return {
        checkedAt: new Date().toISOString(),
        ...(found.email ? { email: found.email, emailSourceUrl: url.toString() } : {}),
        ...(found.phone ? { phone: found.phone, phoneSourceUrl: url.toString() } : {}),
      };
    }
    for (const path of [...candidates, "/contact", "/about"]) {
      try {
        const next = new URL(path, url);
        if (next.origin === url.origin && !pages.some(page => page.pathname === next.pathname) && pages.length < 4) pages.push(next);
      } catch { /* Ignore malformed links. */ }
    }
    const contact = { checkedAt: new Date().toISOString() };
    for (const page of pages) {
      let html;
      try { html = page === url ? home : await readPage(page); } catch { continue; }
      const found = extractPublicContact(html);
      if (!contact.email && found.email) { contact.email = found.email; contact.emailSourceUrl = page.toString(); }
      if (!contact.phone && found.phone) { contact.phone = found.phone; contact.phoneSourceUrl = page.toString(); }
      if (!contact.contactFormUrl && /<form\b/i.test(html) && (/<textarea\b/i.test(html) || (/(?:contact|enquiry|inquiry|get-in-touch)/i.test(page.pathname) && /type=["']email["']/i.test(html)))) contact.contactFormUrl = page.toString();
      if (contact.email && contact.phone && contact.contactFormUrl) break;
    }
    return contact;
  } catch { return {}; }
}

export function isBusinessWebsite(input) {
  try { siteUrl(input); return true; } catch { return false; }
}
