"use client";

import { useEffect } from "react";
import { offerInstall } from "@/lib/pwa/install-client";

/**
 * Rendered after a meaningful action (a saved profile, a created event): the install card may show now rather than
 * after a few visits (docs/design/install-app.md). Renders nothing.
 */
export function OfferInstall() {
  useEffect(() => {
    offerInstall();
  }, []);
  return null;
}
