"use client";

import { useEffect } from "react";

/**
 * Keeps the installed app's icon badge (iPhone home screen, desktop dock) on the unread count shown in the bar:
 * notifications plus conversations with unread messages. A push sets it too, from the service worker, while the
 * app is closed (ADR 0025). Null (signed out, not a member) clears it. Browsers without badges ignore it.
 */
export function useAppBadge(count: number | null) {
  useEffect(() => {
    const nav = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (!nav.setAppBadge || !nav.clearAppBadge) return;
    void (count ? nav.setAppBadge(count) : nav.clearAppBadge()).catch(() => {});
  }, [count]);
}
