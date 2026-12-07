"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { REFRESH_MS } from "./format";

/**
 * Calls `onChange` when something may have changed (ADR 0026): a broadcast on the private Realtime channels named
 * in `topics` (ids only; the page then reads under the database's checks), the window regaining focus, and every
 * REFRESH_MS while the page is visible, for when Realtime is off (local stack, CI) or the socket is blocked.
 */
export function useLive(topics: readonly string[], onChange: () => void) {
  const callback = useRef(onChange);
  useEffect(() => {
    callback.current = onChange;
  });
  const key = topics.join("|");

  useEffect(() => {
    const fire = () => {
      if (document.visibilityState === "visible") callback.current();
    };
    const timer = window.setInterval(fire, REFRESH_MS);
    window.addEventListener("focus", fire);
    document.addEventListener("visibilitychange", fire);

    const supabase = createClient();
    const channels: ReturnType<typeof supabase.channel>[] = [];
    let stopped = false;
    // Private channels need the person's token; without Realtime this quietly does nothing.
    supabase.realtime
      .setAuth()
      .then(() => {
        if (stopped) return;
        for (const topic of key.split("|").filter(Boolean)) {
          channels.push(
            supabase
              .channel(topic, { config: { private: true } })
              .on("broadcast", { event: "*" }, () => callback.current())
              .subscribe(),
          );
        }
      })
      .catch(() => undefined);

    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", fire);
      document.removeEventListener("visibilitychange", fire);
      for (const channel of channels) void supabase.removeChannel(channel);
    };
  }, [key]);
}
