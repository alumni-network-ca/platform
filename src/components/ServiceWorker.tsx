"use client";

import { useEffect } from "react";
import { publicEnv } from "@/config/env/public";

/** Served from public/: the offline page and build files, never a page (ADR 0024). */
export const SERVICE_WORKER_URL = "/sw.js";

/**
 * Registers the service worker on production builds. In development it would serve stale build files over hot
 * reload, so there any worker left from a local production run is removed instead.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (!publicEnv.isProductionBuild) {
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => registrations.forEach((r) => void r.unregister()));
      return;
    }
    const register = () =>
      void navigator.serviceWorker
        .register(SERVICE_WORKER_URL, { scope: "/", updateViaCache: "none" })
        .catch(() => {
          // No worker means no offline page; the app itself works the same.
        });
    if (document.readyState === "complete") register();
    else {
      window.addEventListener("load", register, { once: true });
      return () => window.removeEventListener("load", register);
    }
  }, []);
  return null;
}
