"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { refreshSchoolConfig } from "@/lib/tenant/config";
import { requireMessages } from "@/lib/messages/server";
import { errorKey, type MessageContact, type MessageRow } from "@/lib/messages/format";
import { requireStaff } from "@/lib/auth/staff";
import { pushNow } from "@/lib/push/now";

// Messages (ADR 0026). Each action runs as the signed-in person: the database functions check the school's
// switches, their membership, the conversation, blocks and contact choices on every call.

export type Result<T = null> =
  { ok: true; data: T } | { ok: false; error: "failed" | "rate" | "tooLong" | "forbidden" };

type RpcError = { code?: string; message: string } | null;

function fail(error: NonNullable<RpcError>): Result<never> {
  return { ok: false, error: errorKey(error.code, error.message) };
}

async function rpc<T>(
  call: (
    supabase: Awaited<ReturnType<typeof requireMessages>>["supabase"],
    schoolId: string,
  ) => PromiseLike<{ data: T | null; error: RpcError }>,
): Promise<Result<T>> {
  const { supabase, school } = await requireMessages("/messages");
  const { data, error } = await call(supabase, school.id);
  // A successful call returns its data; void functions return null, which callers ignore.
  return error ? fail(error) : { ok: true, data: data as T };
}

const isUuid = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);

// Reading -------------------------------------------------------------------------------------------------------

/** Newest first: the latest page, or the page before `before`. */
export async function loadMessages(conversation: string, before?: string | null) {
  if (!isUuid(conversation)) return { ok: false, error: "failed" } as const;
  return rpc<MessageRow[]>((supabase) =>
    supabase.rpc("get_messages", { p_conv: conversation, p_before: before ?? undefined }),
  );
}

export async function loadHeader(conversation: string) {
  if (!isUuid(conversation)) return { ok: false, error: "failed" } as const;
  const result = await rpc((supabase) =>
    supabase.rpc("get_conversation", { p_conv: conversation }),
  );
  return result.ok ? { ok: true as const, data: result.data?.[0] ?? null } : result;
}

/**
 * The newest page and the header in one request. Server actions run one at a time per page and navigations wait
 * behind them, so the conversation's refresh is one action, not two.
 */
export async function loadConversation(conversation: string) {
  const [page, head] = await Promise.all([loadMessages(conversation), loadHeader(conversation)]);
  return { page, head };
}

export async function markRead(conversation: string) {
  if (!isUuid(conversation)) return { ok: false, error: "failed" } as const;
  return rpc((supabase) => supabase.rpc("mark_conversation_read", { p_conv: conversation }));
}

// Writing -------------------------------------------------------------------------------------------------------

export async function sendMessage(conversation: string, body: string) {
  if (!isUuid(conversation) || typeof body !== "string")
    return { ok: false, error: "failed" } as const;
  if (body.trim().length > 4000) return { ok: false, error: "tooLong" } as const;
  const result = await rpc((supabase) =>
    supabase.rpc("send_message", { p_conv: conversation, p_body: body }),
  );
  // send_message wrote the others' notifications: push them now, not at the next sweep.
  if (result.ok) pushNow("a message");
  return result;
}

export async function editMessage(message: string, body: string) {
  if (!isUuid(message) || typeof body !== "string") return { ok: false, error: "failed" } as const;
  return rpc((supabase) => supabase.rpc("edit_message", { p_message: message, p_body: body }));
}

export async function deleteMessage(message: string) {
  if (!isUuid(message)) return { ok: false, error: "failed" } as const;
  return rpc((supabase) => supabase.rpc("delete_message", { p_message: message }));
}

export async function reportMessage(message: string, reason: string) {
  if (!isUuid(message)) return { ok: false, error: "failed" } as const;
  const result = await rpc((supabase) =>
    supabase.rpc("report_message", {
      p_message: message,
      p_reason: String(reason ?? "").slice(0, 500),
    }),
  );
  // The moderators' "message reported" notifications.
  if (result.ok) pushNow("a report");
  return result;
}

export async function answerRequest(conversation: string, accept: boolean) {
  if (!isUuid(conversation)) return { ok: false, error: "failed" } as const;
  const result = await rpc((supabase) =>
    supabase.rpc("answer_message_request", { p_conv: conversation, p_accept: !!accept }),
  );
  revalidatePath("/", "layout");
  return result;
}

/** until: "8h", "1w", "always" or null to unmute. */
export async function muteConversation(conversation: string, until: "8h" | "1w" | "always" | null) {
  if (!isUuid(conversation)) return { ok: false, error: "failed" } as const;
  const at =
    until === "8h"
      ? new Date(Date.now() + 8 * 3600_000).toISOString()
      : until === "1w"
        ? new Date(Date.now() + 7 * 86_400_000).toISOString()
        : until === "always"
          ? "infinity"
          : null;
  return rpc((supabase) =>
    supabase.rpc("mute_conversation", { p_conv: conversation, p_until: at as string }),
  );
}

export async function blockPerson(user: string, block: boolean) {
  if (!isUuid(user)) return { ok: false, error: "failed" } as const;
  const result = await rpc((supabase, schoolId) =>
    supabase.rpc("block_user", { p_inst: schoolId, p_user: user, p_block: !!block }),
  );
  revalidatePath("/messages", "layout");
  return result;
}

export async function leaveGroup(conversation: string) {
  if (!isUuid(conversation)) return { ok: false, error: "failed" } as const;
  const result = await rpc((supabase) => supabase.rpc("leave_group", { p_conv: conversation }));
  if (result.ok) redirect("/messages");
  return result;
}

// Starting ------------------------------------------------------------------------------------------------------

/** "Message the school" (an alumnus), or staff opening an alumnus's conversation with the school. */
export async function openSchoolConversation(form: FormData) {
  const alumnus = form.get("alumnus");
  const { supabase, school } = await requireMessages("/messages");
  const { data, error } = await supabase.rpc("start_school_conversation", {
    p_inst: school.id,
    ...(isUuid(alumnus) ? { p_alumnus: alumnus } : {}),
  });
  if (error || !data) redirect("/messages?error=forbidden");
  redirect(`/messages/${data}`);
}

/** "Message" on a profile: a direct conversation with that alumnus (a request first). */
export async function openDirect(form: FormData) {
  const profile = form.get("profile");
  if (!isUuid(profile)) redirect("/messages");
  const { supabase, school } = await requireMessages("/messages");
  const { data, error } = await supabase.rpc("start_direct", {
    p_inst: school.id,
    p_profile: profile,
  });
  if (error || !data) redirect(`/messages?error=${errorKey(error?.code, error?.message)}`);
  redirect(`/messages/${data}`);
}

/** The inbox search: alumni the caller could start (or reopen) a direct conversation with. */
export async function searchDirectPeople(query: string) {
  return rpc((supabase, schoolId) =>
    supabase.rpc("direct_message_people", {
      p_inst: schoolId,
      p_query: String(query ?? "").slice(0, 80),
    }),
  );
}

// Groups --------------------------------------------------------------------------------------------------------

export async function searchPeople(query: string) {
  return rpc((supabase, schoolId) =>
    supabase.rpc("messageable_people", {
      p_inst: schoolId,
      p_query: String(query ?? "").slice(0, 80),
    }),
  );
}

export async function groupSource(source: { year?: number; event?: string }) {
  const result = await rpc((supabase, schoolId) =>
    supabase.rpc("messageable_group_source", {
      p_inst: schoolId,
      ...(Number.isInteger(source.year) ? { p_grad_year: source.year } : {}),
      ...(isUuid(source.event) ? { p_event: source.event } : {}),
    }),
  );
  return result.ok ? { ok: true as const, data: result.data?.[0] ?? null } : result;
}

export async function createGroup(input: {
  name: string;
  description: string;
  announcementsOnly: boolean;
  members: string[];
}) {
  const name = String(input.name ?? "").trim();
  if (name.length < 1 || name.length > 60) return { ok: false, error: "failed" } as const;
  const result = await rpc((supabase, schoolId) =>
    supabase.rpc("create_group", {
      p_inst: schoolId,
      p_name: name,
      p_description: String(input.description ?? "").slice(0, 200),
      p_announcements_only: !!input.announcementsOnly,
      p_members: (input.members ?? []).filter(isUuid).slice(0, 300),
    }),
  );
  const created = result.ok ? result.data?.[0] : undefined;
  if (created) redirect(`/messages/${created.id}`);
  return result;
}

export async function updateGroup(
  conversation: string,
  input: { name: string; description: string; announcementsOnly: boolean },
) {
  if (!isUuid(conversation)) return { ok: false, error: "failed" } as const;
  const result = await rpc((supabase) =>
    supabase.rpc("update_group", {
      p_conv: conversation,
      p_name: String(input.name ?? "").slice(0, 60),
      p_description: String(input.description ?? "").slice(0, 200),
      p_announcements_only: !!input.announcementsOnly,
    }),
  );
  revalidatePath(`/messages/${conversation}`, "layout");
  return result;
}

export async function addMembers(conversation: string, users: string[]) {
  if (!isUuid(conversation)) return { ok: false, error: "failed" } as const;
  const result = await rpc((supabase) =>
    supabase.rpc("add_group_members", {
      p_conv: conversation,
      p_users: (users ?? []).filter(isUuid).slice(0, 300),
    }),
  );
  revalidatePath(`/messages/${conversation}`, "layout");
  return result;
}

export async function removeMember(conversation: string, user: string) {
  if (!isUuid(conversation) || !isUuid(user)) return { ok: false, error: "failed" } as const;
  const result = await rpc((supabase) =>
    supabase.rpc("remove_group_member", { p_conv: conversation, p_user: user }),
  );
  revalidatePath(`/messages/${conversation}`, "layout");
  return result;
}

export async function setAdmin(conversation: string, user: string, admin: boolean) {
  if (!isUuid(conversation) || !isUuid(user)) return { ok: false, error: "failed" } as const;
  const result = await rpc((supabase) =>
    supabase.rpc("set_group_admin", { p_conv: conversation, p_user: user, p_admin: !!admin }),
  );
  revalidatePath(`/messages/${conversation}`, "layout");
  return result;
}

// Settings ------------------------------------------------------------------------------------------------------

export async function saveContact(contact: MessageContact | null, showSeen: boolean | null) {
  if (contact !== null && !["nobody", "school", "alumni"].includes(contact))
    return { ok: false, error: "failed" } as const;
  const result = await rpc((supabase, schoolId) =>
    supabase.rpc("set_message_settings", {
      p_inst: schoolId,
      ...(contact ? { p_contact: contact } : {}),
      ...(showSeen === null ? {} : { p_show_seen: !!showSeen }),
    }),
  );
  revalidatePath("/messages", "layout");
  return result;
}

/** The school's two switches, from School settings (school admins). The console has its own action. */
export async function saveSchoolMessages(messages: boolean, alumni: boolean): Promise<Result> {
  const { supabase, school } = await requireStaff("/admin/settings", "settings.manage");
  const { error } = await supabase.rpc("set_school_messages", {
    p_inst: school.id,
    p_messages: !!messages,
    p_alumni: !!messages && !!alumni,
  });
  if (error) return fail(error);
  refreshSchoolConfig(school.id);
  revalidatePath("/", "layout");
  return { ok: true, data: null };
}

// Moderation ----------------------------------------------------------------------------------------------------

export async function decideReport(report: string, action: "remove" | "remove_member" | "dismiss") {
  if (!isUuid(report) || !["remove", "remove_member", "dismiss"].includes(action))
    return { ok: false, error: "failed" } as const;
  const { supabase } = await requireStaff("/admin/messages/reports", "messages.moderate");
  const { error } = await supabase.rpc("decide_message_report", {
    p_report: report,
    p_action: action,
  });
  if (error) return fail(error);
  revalidatePath("/admin", "layout");
  return { ok: true, data: null } as const;
}
