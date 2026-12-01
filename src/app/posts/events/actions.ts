"use server";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth/account";
import { field } from "@/lib/admin/forms";
import { sendQueuedEmails } from "@/lib/email/send";
import { EVENT_LIMITS, isEventUrl, parseYears, type RsvpAnswer } from "@/lib/events/events";
import { schoolTimeToDate } from "@/lib/posts/posts";

// Events, both sides (EVT-02..EVT-05; ADR 0023). Every write goes through the database functions, which check the
// caller's permission or organizer rights and write the audit log; the checks here only turn a bad form into a clear
// message before the database refuses it. Alumni and school admins share these actions; `from` says where to return.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type EventFormError =
  | "title"
  | "description"
  | "start"
  | "end"
  | "place"
  | "link"
  | "capacity"
  | "years"
  | "ownClass"
  | "people"
  | "forbidden"
  | "failed";
export type EventFormState = { error: EventFormError | null };

const fail = (error: EventFormError): EventFormState => ({ error });
function fromDatabase(error: { code?: string; message?: string }): EventFormState {
  if (error.code === "42501") return fail("forbidden");
  const m = error.message ?? "";
  if (m.includes("own class")) return fail("ownClass");
  if (m.includes("start in the future") || m.includes("three years")) return fail("start");
  if (m.includes("place or an online link")) return fail("place");
  if (m.includes("alumni of this school") || m.includes("needs an organizer"))
    return fail("people");
  if (error.code === "23514") {
    if (m.includes("url")) return fail("link");
    if (m.includes("capacity")) return fail("capacity");
    if (m.includes("audience")) return fail("years");
    if (m.includes("ends_at") || m.includes("check")) return fail("end");
  }
  return fail("failed");
}

const ids = (form: FormData, name: string) =>
  [...new Set(form.getAll(name).map(String))].filter((v) => UUID.test(v));

/** Where to go once an event is saved: the admin's editor, or the alumni event page. */
const back = (from: string, id: string, outcome: string) =>
  from === "admin"
    ? `/admin/posts/events/${id}?saved=${outcome}`
    : `/posts/events/${id}?saved=${outcome}`;

export async function saveEvent(_: EventFormState, form: FormData): Promise<EventFormState> {
  const { supabase, school } = await requireAccess("/posts");
  const from = field(form, "from") === "admin" ? "admin" : "alumni";
  const id = field(form, "id");
  if (id && !UUID.test(id)) notFound();
  const kind = field(form, "kind");
  if (kind !== "reunion" && kind !== "other") return fail("failed");

  const title = field(form, "title");
  if (!title || title.length > EVENT_LIMITS.title) return fail("title");
  const description = field(form, "description");
  if (description.length > EVENT_LIMITS.description) return fail("description");
  const start = schoolTimeToDate(field(form, "starts_at"));
  if (!start) return fail("start");
  const end = schoolTimeToDate(field(form, "ends_at"));
  if (!end || end <= start || end.getTime() - start.getTime() > 14 * 86_400_000) return fail("end");

  const online = field(form, "where") === "online";
  const placeName = online ? "" : field(form, "place_name");
  const placeAddress = online ? "" : field(form, "place_address");
  const onlineUrl = online ? field(form, "online_url") : "";
  if (online ? !onlineUrl : !placeName) return fail("place");
  if (placeName.length > EVENT_LIMITS.placeName || placeAddress.length > EVENT_LIMITS.placeAddress)
    return fail("place");
  const ticketUrl = field(form, "ticket_url");
  if (!isEventUrl(onlineUrl) || !isEventUrl(ticketUrl)) return fail("link");

  const capacityText = field(form, "capacity");
  const capacity = capacityText ? Number(capacityText) : null;
  if (
    capacity !== null &&
    (!Number.isInteger(capacity) || capacity < 1 || capacity > EVENT_LIMITS.capacity)
  )
    return fail("capacity");

  const audience = field(form, "audience");
  if (audience !== "school" && audience !== "years" && audience !== "invite") return fail("failed");
  const years = audience === "years" ? parseYears(field(form, "years")) : [];
  if (!years) return fail("years");
  const invitees = audience === "invite" ? ids(form, "invitees") : [];
  if (audience === "invite" && !invitees.length) return fail("people");

  const { data: saved, error } = await supabase.rpc("save_event", {
    p_inst: school.id,
    p_event: id || undefined,
    p_kind: kind,
    p_title: title,
    p_description: description,
    p_starts_at: start.toISOString(),
    p_ends_at: end.toISOString(),
    p_place_name: placeName || undefined,
    p_place_address: placeAddress || undefined,
    p_online_url: onlineUrl || undefined,
    p_ticket_url: ticketUrl || undefined,
    p_capacity: capacity ?? undefined,
    p_audience: audience,
    p_years: years,
    p_organizers: ids(form, "organizers"),
    p_invitees: invitees,
  });
  if (error || !saved) return fromDatabase(error ?? {});

  let outcome = "saved";
  if (field(form, "intent") === "submit") {
    const { data: status, error: submitError } = await supabase.rpc("submit_event", {
      p_event: saved,
      p_notify: form.get("notify") === "on",
    });
    if (submitError) return fromDatabase(submitError);
    outcome = status === "published" ? "published" : "pending";
  }
  // A change of date, time or place emails the people who answered; approval and publishing email the organizers.
  await sendQueuedEmails(saved);
  revalidatePath("/", "layout");
  redirect(back(from, saved, outcome));
}

/** Sends a saved draft (or a rejected event) on: to review for alumni, live at once for school admins. */
export async function submitEvent(form: FormData) {
  const { supabase } = await requireAccess("/posts");
  const id = field(form, "id");
  if (!UUID.test(id)) notFound();
  const from = field(form, "from");
  const { data: status, error } = await supabase.rpc("submit_event", {
    p_event: id,
    p_notify: form.get("notify") === "on",
  });
  if (error) redirect(back(from, id, "error"));
  await sendQueuedEmails(id);
  revalidatePath("/", "layout");
  redirect(back(from, id, status === "published" ? "published" : "pending"));
}

export async function cancelEvent(form: FormData) {
  const { supabase } = await requireAccess("/posts");
  const id = field(form, "id");
  if (!UUID.test(id)) notFound();
  const message = field(form, "message").slice(0, EVENT_LIMITS.reason);
  const { error } = await supabase.rpc("cancel_event", {
    p_event: id,
    p_message: message || undefined,
  });
  if (error) redirect(back(field(form, "from"), id, "error"));
  await sendQueuedEmails(id);
  revalidatePath("/", "layout");
  redirect(back(field(form, "from"), id, "cancelled"));
}

export async function deleteEvent(form: FormData) {
  const { supabase } = await requireAccess("/posts");
  const id = field(form, "id");
  if (!UUID.test(id)) notFound();
  const { error } = await supabase.rpc("delete_event", { p_event: id });
  if (error) redirect(back(field(form, "from"), id, "error"));
  revalidatePath("/", "layout");
  redirect(
    field(form, "from") === "admin" ? "/admin/posts?saved=deleted" : "/posts?saved=withdrawn",
  );
}

export type ReviewState = { error: "reason" | "started" | "forbidden" | "failed" | null };

/** A school admin approves or rejects a pending event (EVT-04). */
export async function reviewEvent(_: ReviewState, form: FormData): Promise<ReviewState> {
  const { supabase } = await requireAccess("/admin/posts");
  const id = field(form, "id");
  if (!UUID.test(id)) notFound();
  const approve = field(form, "decision") === "approve";
  const reason = field(form, "reason").slice(0, EVENT_LIMITS.reason);
  if (!approve && !reason) return { error: "reason" };
  const { error } = await supabase.rpc("review_event", {
    p_event: id,
    p_approve: approve,
    p_reason: reason || undefined,
    p_notify: approve && form.get("notify") === "on",
  });
  if (error) {
    if (error.message?.includes("already started")) return { error: "started" };
    return { error: error.code === "42501" ? "forbidden" : "failed" };
  }
  await sendQueuedEmails(id);
  revalidatePath("/", "layout");
  redirect(`/admin/posts?kind=review&saved=${approve ? "approved" : "rejected"}`);
}

export type RsvpState = {
  error: "full" | "closed" | "forbidden" | "failed" | null;
  saved?: boolean;
};

/** Going, maybe or can't go, with guests and a note for the organizers (EVT-05). */
export async function answerEvent(_: RsvpState, form: FormData): Promise<RsvpState> {
  const { supabase } = await requireAccess("/posts");
  const id = field(form, "id");
  if (!UUID.test(id)) notFound();
  const answer = field(form, "answer") as RsvpAnswer;
  if (!["going", "maybe", "declined"].includes(answer)) return { error: "failed" };
  const guests = Math.min(EVENT_LIMITS.guests, Math.max(0, Number(field(form, "guests")) || 0));
  const note = field(form, "note").slice(0, EVENT_LIMITS.note);
  const { error } = await supabase.rpc("rsvp_event", {
    p_event: id,
    p_answer: answer,
    p_guests: answer === "declined" ? 0 : guests,
    p_note: note || undefined,
  });
  if (error) {
    if (error.message?.includes("full")) return { error: "full" };
    if (error.message?.includes("closed")) return { error: "closed" };
    return { error: error.code === "42501" ? "forbidden" : "failed" };
  }
  await sendQueuedEmails(id);
  revalidatePath(`/posts/events/${id}`);
  revalidatePath("/posts");
  return { error: null, saved: true };
}

export async function withdrawAnswer(form: FormData) {
  const { supabase } = await requireAccess("/posts");
  const id = field(form, "id");
  if (!UUID.test(id)) notFound();
  await supabase.rpc("withdraw_rsvp", { p_event: id });
  revalidatePath(`/posts/events/${id}`);
  revalidatePath("/posts");
}

export type Person = { userId: string; name: string; gradYear: number };

/**
 * People an organizer can add as co-organizers or invitees: alumni of this school whose profile is visible to members
 * (the directory's rule), by name. Never an email or another contact detail.
 */
export async function searchPeople(query: string): Promise<Person[]> {
  const { supabase, school, user } = await requireAccess("/posts");
  const q = query
    .trim()
    // Characters that mean something in a PostgREST filter are dropped; names don't need them to match.
    .replace(/[%_,()\\"'.:*]/g, " ")
    .slice(0, 60);
  if (q.length < 2) return [];
  const words = q.split(/\s+/).filter(Boolean).slice(0, 3);
  let request = supabase
    .from("alumni_profiles")
    .select("user_id, first_name, preferred_name, last_name, grad_year")
    .eq("institution_id", school.id)
    .eq("status", "active")
    .eq("visibility", "members")
    .not("user_id", "is", null)
    .neq("user_id", user.id)
    .order("last_name")
    .limit(8);
  for (const w of words)
    request = request.or(
      `first_name.ilike.%${w}%,last_name.ilike.%${w}%,preferred_name.ilike.%${w}%`,
    );
  const { data, error } = await request;
  if (error) return [];
  return (data ?? []).map((p) => ({
    userId: p.user_id!,
    name: `${p.preferred_name?.trim() || p.first_name} ${p.last_name}`,
    gradYear: p.grad_year,
  }));
}
