import express from "express";
import cors from "cors";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import authRoutes from "./routes/authRoutes.js";
import leadRoutes from "./routes/leadRoutes.js";
import salesRoutes from "./routes/salesRoutes.js";
import privacyRoutes from "./routes/privacyRoutes.js";
import waitlistRoutes from "./routes/waitlistRoutes.js";
import discoveryRoutes from "./routes/discoveryRoutes.js";
import platformRoutes from "./routes/platformRoutes.js";
import { publicInternships } from "./routes/internships.js";
import publicStatsRoutes from "./routes/publicStatsRoutes.js";
import announcementRoutes from "./routes/announcementRoutes.js";
import outboundQueueRoutes from "./routes/outboundQueueRoutes.js";
import journeyRoutes from "./routes/journeyRoutes.js";
import workflowRoutes from './routes/workflowRoutes.js';
import portalRoutes from './routes/portalRoutes.js';
import publicInvoiceRoutes from './routes/publicInvoiceRoutes.js';
import certificateRoutes from './routes/certificateRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import invoiceRoutes from './routes/invoiceRoutes.js';
import manualSubscriptionRoutes from "./routes/manualSubscriptionRoutes.js";
import productEventRoutes from "./routes/productEventRoutes.js";
import {
  getPlatformSettings,
  isMaintenanceActive,
} from "./services/platformSettingsService.js";
import { verifyJwt } from "./middleware/auth.js";
import { UserModel } from "./models/index.js";
import { databaseReady } from "./config/database.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { preventQueryOperatorInjection, securityHeaders } from "./middleware/security.js";
const app = express();
app.disable("x-powered-by");
// Render sits behind a reverse proxy; use the forwarded client IP for rate limits.
app.set("trust proxy", 1);
const allowedOrigins = new Set(
  [process.env.CLIENT_ORIGIN, process.env.FRONTEND_URL, process.env.CORS_ORIGINS, "http://localhost:5173"]
    .filter(Boolean)
    .join(",")
    .split(",")
    .map((value) => value.trim().replace(/\/+$/, ""))
    .filter(Boolean),
);
[
  "https://www.nexbrief.in",
  "https://nexbrief.in",
  "https://app.nexbrief.in",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
].forEach((origin) => allowedOrigins.add(origin));
app.use(securityHeaders);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const normalized = origin.trim().replace(/\/+$/, "");
      if (allowedOrigins.has(normalized)) return callback(null, true);
      const error = new Error("CORS origin is not allowed.");
      error.status = 403;
      return callback(error);
    },
    credentials: true,
  }),
);
// Keep the original Cashfree webhook bytes available for signature verification.
app.use("/api/subscriptions/webhook", express.raw({ type: "application/json", limit: "1mb" }));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false }));
app.use(preventQueryOperatorInjection);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, "../frontend/public");
const distDir = path.resolve(__dirname, "../frontend/dist");

app.use(express.static(publicDir));
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
}
app.get(["/robots.txt", "/robust.txt"], (_req, res) => {
  res.type("text/plain").send(`User-agent: *
Allow: /
Allow: /features
Allow: /how-it-works
Allow: /pricing
Allow: /internships
Allow: /testimonials
Allow: /founder
Allow: /start-free
Allow: /sign-in
Disallow: /app
Disallow: /api/

Sitemap: https://www.nexbrief.in/sitemap.xml
`);
});

app.get("/sitemap.xml", (_req, res) => {
  res.type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://www.nexbrief.in/internships</loc></url>
  <url>
    <loc>https://www.nexbrief.in/</loc>
    <lastmod>2026-11-13</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>https://www.nexbrief.in/features</loc>
    <lastmod>2026-11-13</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>https://www.nexbrief.in/how-it-works</loc>
    <lastmod>2026-11-13</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>https://www.nexbrief.in/pricing</loc>
    <lastmod>2026-11-13</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>https://www.nexbrief.in/testimonials</loc>
    <lastmod>2026-11-13</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://www.nexbrief.in/founder</loc>
    <lastmod>2026-11-13</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://www.nexbrief.in/start-free</loc>
    <lastmod>2026-11-13</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://www.nexbrief.in/sign-in</loc>
    <lastmod>2026-11-13</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
</urlset>`);
});

app.get("/api/health", async (_req, res) => {
  const settings = await getPlatformSettings();
  res.json({
    ok: true,
    service: "nexbrief-api",
    database: databaseReady() ? "connected" : "setup-required",
    maintenance: settings.maintenanceMode,
    registrationsPaused: settings.pauseRegistrations,
    ai: process.env.NVIDIA_API_KEY || process.env.OPENAI_API_KEY ? "configured" : "mock",
    payments: process.env.CASHFREE_APP_ID && process.env.CASHFREE_SECRET_KEY ? "cashfree-configured" : "cashfree-setup-required",
  });
});

app.get("/api/status", async (_req, res) => {
  const settings = await getPlatformSettings();
  res.json({
    ok: true,
    maintenance: settings.maintenanceMode,
    pauseRegistrations: settings.pauseRegistrations,
    notice: settings.maintenanceNotice,
  });
});

app.use("/api", (req, res, next) =>
  databaseReady()
    ? next()
    : res.status(503).json({
        error: {
          code: "DATABASE_NOT_CONFIGURED",
          message: "Configure MONGODB_URI to use persistent APIs.",
        },
      }),
);

app.use("/api", async (req, res, next) => {
  if (!isMaintenanceActive()) return next();
  // Allow health/status, platform administration, and auth endpoints
  if (
    req.path === "/health" ||
    req.path === "/status" ||
    req.path === "/public/stats" ||
    req.path.startsWith("/platform") ||
    req.path.startsWith("/admin/announcements") ||
    req.path.startsWith("/auth") ||
    req.path === "/waitlist" ||
    req.path === "/waitlist/count" ||
    req.path === "/subscriptions/webhook"
  ) {
    return next();
  }
  // Check if caller is a platform owner with a valid token
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (token) {
    const claims = verifyJwt(token);
    if (claims?.sub) {
      const user = await UserModel.findById(claims.sub).select("platformOwner").lean();
      if (user?.platformOwner) return next();
    }
  }
  const settings = await getPlatformSettings();
  return res.status(503).json({
    error: {
      code: "PLATFORM_MAINTENANCE",
      message:
        settings.maintenanceNotice ||
        "NexBrief is currently undergoing scheduled maintenance. Please check back shortly.",
    },
  });
});
app.use("/api/auth", authRoutes);
app.use('/api',certificateRoutes);
app.use("/api", publicStatsRoutes);
app.use("/api/internships", publicInternships);
app.use("/api/platform", platformRoutes);
app.use("/api", announcementRoutes);
// Public waitlist routes must be registered before any catch-all /api router
// that installs requireAuth with router.use(). Admin and feedback routes still
// enforce their own authentication inside waitlistRoutes.
app.use("/api", waitlistRoutes);
app.use("/api", manualSubscriptionRoutes);
app.use("/api/product-events", productEventRoutes);
app.use("/api/leads", leadRoutes);
import clientRoutes from "./routes/clientRoutes.js";
import projectRoutes from "./routes/projectRoutes.js";
app.use("/api/clients", clientRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api", journeyRoutes);
app.use('/api',workflowRoutes);
app.use('/api',portalRoutes);
app.use('/api',publicInvoiceRoutes);
app.use('/api/reviews',reviewRoutes);
app.use('/api/invoices',invoiceRoutes);
app.use("/api", salesRoutes);
app.use("/api/privacy", privacyRoutes);
app.use("/api/growth", discoveryRoutes);
app.use("/api/growth/outbound", outboundQueueRoutes);

app.use((req, res, next) => {
  if (req.method !== "GET" || req.path.startsWith("/api/")) return next();
  const indexHtml = path.join(distDir, "index.html");
  if (fs.existsSync(indexHtml)) {
    return res.sendFile(indexHtml);
  }
  next();
});

app.use(notFound);
app.use(errorHandler);
export default app;
