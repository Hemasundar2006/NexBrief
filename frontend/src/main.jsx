import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import "./ui-consistency.css";
import { WorkspaceSkeleton } from "./SkeletonLoader.jsx";

const rawPath = window.location.pathname.toLowerCase().replace(/\/+$/, "") || "/";

let Page;
if (rawPath.startsWith('/proposal/')) {
  Page = lazy(() => import('./ClientProposalPage.jsx'));
} else if (rawPath.startsWith('/inquiry/')) {
  Page = lazy(() => import('./InquiryPage.jsx'));
} else if (rawPath.startsWith('/review/')) {
  Page = lazy(() => import('./ClientReviewPage.jsx'));
} else if (rawPath.startsWith('/client/')) {
  Page = lazy(() => import('./ClientPortalPageV2.jsx'));
} else if (rawPath.startsWith('/verify-certificate/')) {
  Page = lazy(() => import('./CertificateVerificationPage.jsx'));
} else if (rawPath === "/" || rawPath === "") {
  Page = lazy(() => import("./LandingEntry.jsx"));
} else if (rawPath === "/internships") {
  Page = lazy(() => import("./Internships.jsx"));
} else if (rawPath === "/features") {
  Page = lazy(() => import("./FeaturesPage.jsx"));
} else if (rawPath === "/how-it-works" || rawPath === "/how") {
  Page = lazy(() => import("./HowItWorksPage.jsx"));
} else if (rawPath === "/pricing") {
  Page = lazy(() => import("./PricingPage.jsx"));
} else if (rawPath === "/waitlist") {
  Page = lazy(() => import("./WaitlistPage.jsx"));
} else if (rawPath === "/feedback") {
  Page = lazy(() => import("./PaidFeedbackPage.jsx"));
} else if (rawPath === "/testimonials") {
  Page = lazy(() => import("./TestimonialsPage.jsx"));
} else if (rawPath === "/founder") {
  Page = lazy(() => import("./FounderPage.jsx"));
} else if (["/privacy", "/privacy-policy", "/terms", "/terms-and-conditions", "/refund-policy"].includes(rawPath)) {
  Page = lazy(() => import("./LegalPage.jsx"));
} else if (rawPath === "/sign-in" || rawPath === "/start-free") {
  Page = lazy(() =>
    import("./AuthPage.jsx").then(({ default: AuthPage }) => ({
      default: () => (
        <AuthPage mode={rawPath === "/start-free" ? "signup" : "signin"} />
      ),
    })),
  );
} else if (rawPath === "/forgot-password" || rawPath === "/reset-password") {
  Page = lazy(() => import("./PasswordResetPage.jsx").then(({ default: PasswordResetPage }) => ({ default: () => <PasswordResetPage request={rawPath === "/forgot-password"} /> })));
} else {
  Page = lazy(() => import("./App.jsx"));
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Suspense fallback={<WorkspaceSkeleton message="Loading NexBrief…" />}>
      <Page />
    </Suspense>
  </StrictMode>,
);
