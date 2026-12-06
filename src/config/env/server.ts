// Server and proxy variables that are not secret. No `server-only` marker, because proxy.ts imports this file; a
// browser import would only see the defaults. Secrets go in ./secrets.ts.
import { required } from "./read";

export const serverEnv = {
  /** The domain schools are subdomains of (ADR 0001): herzliah.<rootDomain>. */
  get rootDomain() {
    return process.env.ROOT_DOMAIN ?? "localhost";
  },
  /** Public email address for school inquiries from the platform homepage. */
  get platformContactEmail() {
    return process.env.PLATFORM_CONTACT_EMAIL?.trim() || "schools@alumninetwork.ca";
  },
  /** True only on Vercel PR previews, which pick the school with the tenant cookie. */
  get isPreview() {
    return process.env.VERCEL_ENV === "preview";
  },
  /** This build's commit, set by Vercel. Part of every cross-request cache key, so a deploy starts a fresh cache. */
  get deploymentId() {
    return process.env.VERCEL_GIT_COMMIT_SHA ?? "local";
  },
  /** The school a PR preview shows when no tenant cookie is set. */
  get previewDefaultSchool() {
    return process.env.PREVIEW_DEFAULT_SCHOOL ?? "herzliah";
  },
  /** Who push services contact about our pushes (RFC 8292): a mailto: of the platform's support address. */
  get vapidSubject() {
    return process.env.VAPID_SUBJECT?.trim() || `mailto:${this.platformContactEmail}`;
  },
  /** Emails are sent from noreply@<emailFromDomain>, verified in Resend (DEC-12, EML-02). */
  get emailFromDomain() {
    return required("EMAIL_FROM_DOMAIN", process.env.EMAIL_FROM_DOMAIN);
  },
};
