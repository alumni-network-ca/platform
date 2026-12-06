// Variables the browser may see. Each one is read as a literal process.env.NEXT_PUBLIC_* reference: Next inlines only
// those into the browser bundle at build time, so never read them through a variable name.
import { required } from "./read";

export const publicEnv = {
  /** A production build (next build), local or deployed: the service worker runs only there (ADR 0024). */
  /** Web Push public key (ADR 0025), base64url. Unset: the app offers no phone notifications. */
  get vapidPublicKey(): string | undefined {
    return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || undefined;
  },
  get isProductionBuild() {
    return process.env.NODE_ENV === "production";
  },
  get supabaseUrl() {
    return required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
  },
  get supabasePublishableKey() {
    return required(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    );
  },
};
