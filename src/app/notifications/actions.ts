"use server";

import { revalidatePath } from "next/cache";
import { requireAccess } from "@/lib/auth/account";

// Notifications (docs/design/notifications.md §2). Each call reads and writes the caller's own rows only
// (mark_notifications_read runs as them).

export async function markAllRead() {
  const { supabase, school } = await requireAccess("/notifications");
  const { error } = await supabase.rpc("mark_notifications_read", { p_inst: school.id });
  if (error) throw new Error(`Could not mark the notifications read: ${error.message}`);
  revalidatePath("/", "layout");
}
