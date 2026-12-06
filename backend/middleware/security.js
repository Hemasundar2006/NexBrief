import { databaseReady } from "../config/database.js";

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
  (req, res, next) => {
    const key = `${req.ip}:${req.method}:${req.baseUrl}${req.path}`,
      now = Date.now(),
      entry = attempts.get(key);
    if (!entry || entry.reset < now) {
      attempts.set(key, { count: 1, reset: now + windowMs });
      return next();
    }
    if (entry.count >= max)
      return res.status(429).json({ error: { code: "RATE_LIMITED" } });
    entry.count++;
    next();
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
