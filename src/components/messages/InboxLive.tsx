"use client";

import { useRouter } from "next/navigation";
import { useLive } from "@/lib/messages/live";

/** Keeps a server-rendered messages page current: refetches it on a live update, on focus and every 15 s. */
export function InboxLive({ topics }: { topics: string[] }) {
  const router = useRouter();
  useLive(topics, () => router.refresh());
  return null;
}
