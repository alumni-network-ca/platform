"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { useLanguage } from "@/components/LanguageProvider";
import { KEPT_AFTER_MS, syncKeptPages } from "@/lib/pwa/kept-pages";

/**
 * Last-seen tabs on the phone (ADR 0027). Opens this person's store, or deletes every store when nothing may be
 * kept, and marks the page as drawn for that store (the service worker keeps only marked pages). When the page
 * itself came from the phone, it refreshes its data at once, with a thin "Updating…" bar until it has.
 */
export function KeptPages({
  storeKey,
  renderedAt,
}: {
  storeKey: string | null;
  renderedAt: number;
}) {
  const router = useRouter();
  const { t } = useLanguage();
  const [updating, startTransition] = useTransition();

  useEffect(() => {
    void syncKeptPages(storeKey);
  }, [storeKey]);

  useEffect(() => {
    if (Date.now() - renderedAt < KEPT_AFTER_MS) return;
    startTransition(() => router.refresh());
    // Once, for the page as it was opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      {storeKey && <span hidden data-kept-pages={storeKey} />}
      {updating && (
        <div
          role="status"
          className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5 animate-pulse bg-white/70"
        >
          <span className="sr-only">{t.nav.updating}</span>
        </div>
      )}
    </>
  );
}
