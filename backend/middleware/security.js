import { databaseReady } from "../config/database.js";
import { redisRateLimit } from "../services/redisService.js";
import { createHash } from "node:crypto";

export function securityHeaders(_req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (process.env.NODE_ENV === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    res.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' https:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  }
  next();
}

const unsafeQueryKeys = new Set(["__proto__", "prototype", "constructor"]);

function containsUnsafeQueryKey(value, depth = 0, seen = new WeakSet()) {
  if (!value || typeof value !== "object" || Buffer.isBuffer(value)) return false;
  if (depth > 32 || seen.has(value)) return true;
  seen.add(value);
  for (const [key, child] of Object.entries(value)) {
    // MongoDB reserves `$` operators and dots for query paths. Reject these
    // as keys in client input; ordinary string values (including apostrophes)
    // remain untouched and are safe when used as data.
    if (key.includes("$") || key.includes(".") || unsafeQueryKeys.has(key)) return true;
    if (containsUnsafeQueryKey(child, depth + 1, seen)) return true;
  }
  return false;
}

export function preventQueryOperatorInjection(req, res, next) {
  if (containsUnsafeQueryKey(req.body) || containsUnsafeQueryKey(req.query)) {
    return res.status(400).json({
      error: {
        code: "UNSAFE_QUERY_KEY",
        message: "Request contains an unsupported field name.",
      },
    });
  }
  return next();
}

const attempts = new Map();
export const rateLimit =
  (max = 30, windowMs = 60000) =>
  async (req, res, next) => {
    const rawKey = `${req.ip}:${req.method}:${req.baseUrl}${req.path}`;
    const key = createHash("sha256").update(rawKey).digest("hex").slice(0, 32);

    try {
      const shared = await redisRateLimit(key, max, windowMs);
      if (shared) {
        res.set("RateLimit-Limit", String(max));
        res.set("RateLimit-Remaining", String(shared.remaining));
        if (!shared.allowed) {
          res.set("Retry-After", String(shared.retryAfter));
          return res.status(429).json({ error: { code: "RATE_LIMITED" } });
        }
        return next();
      }
    } catch {
      // Redis is optional. Continue with the local limiter below.
    }

    const now = Date.now();
    const entry = attempts.get(rawKey);
    if (!entry || entry.reset < now) {
      attempts.set(rawKey, { count: 1, reset: now + windowMs });
      return next();
    }
    if (entry.count >= max) {
      res.set("Retry-After", String(Math.max(1, Math.ceil((entry.reset - now) / 1000))));
      return res.status(429).json({ error: { code: "RATE_LIMITED" } });
    }
    entry.count++;
    return next();
  };
export const requireDatabase = (req, res, next) =>
  req.path === "/health" ||
  req.path.endsWith("/health") ||
  databaseReady()
    ? next()
    : res.status(503).json({
        error: {
          code: "DATABASE_NOT_CONFIGURED",
          message: "Configure MONGODB_URI to use persistent APIs.",
        },
      });
