import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database";
import { EVENT_COLUMNS, type EventRow, type RsvpAnswer } from "./events";

// Reads for events (EVT-02..EVT-07). Every read runs as the signed-in person, through RLS: visible_event_ids() decides
// which events they get (ADR 0023). Attendee names come only from event_attendees(), which hides private profiles.

type Client = SupabaseClient<Database>;

export type Counts = { going: number; guests: number; maybe: number; declined: number };
export type Organizer = { userId: string; name: string | null; gradYear: number | null };
export type Attendee = {
  userId: string;
  name: string | null;
  gradYear: number | null;
  answer: RsvpAnswer;
  guests: number;
  note: string | null;
  answeredAt: string;
  visible: boolean;
};

/** Published events alumni see on News & events: upcoming first by default, or all of them by publication date. */
export function visibleEventsQuery(supabase: Client, schoolId: string) {
  return supabase
    .from("events")
    .select(EVENT_COLUMNS)
    .eq("institution_id", schoolId)
    .in("status", ["published", "cancelled"]);
}

/** One event the caller may read, or null. */
export async function eventById(supabase: Client, schoolId: string, id: string) {
  const { data, error } = await supabase
    .from("events")
    .select(EVENT_COLUMNS)
    .eq("institution_id", schoolId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load the event: ${error.message}`);
  return data as EventRow | null;
}

/** Going, guests, maybe and can't go, per event. */
export async function eventCounts(supabase: Client, ids: string[]): Promise<Map<string, Counts>> {
  if (!ids.length) return new Map();
  const { data, error } = await supabase.rpc("event_counts", { p_events: ids });
  if (error) throw new Error(`Could not count the answers: ${error.message}`);
  return new Map(
    (data ?? []).map((c) => [
      c.event_id,
      { going: c.going, guests: c.guests, maybe: c.maybe, declined: c.declined },
    ]),
  );
}

/** The caller's own answers to these events. */
export async function myAnswers(
  supabase: Client,
  userId: string,
  ids: string[],
): Promise<Map<string, { answer: RsvpAnswer; guests: number; note: string | null }>> {
  if (!ids.length) return new Map();
  const { data, error } = await supabase
    .from("event_rsvps")
    .select("event_id, answer, guests, note")
    .eq("user_id", userId)
    .in("event_id", ids);
  if (error) throw new Error(`Could not load your answers: ${error.message}`);
  return new Map(
    (data ?? []).map((r) => [r.event_id, { answer: r.answer, guests: r.guests, note: r.note }]),
  );
}

/**
 * The organizers of each event, with a name where their profile is readable (visible to members, or one's own).
 * An event with no organizer row is organized by the school.
 */
export async function organizersOf(
  supabase: Client,
  schoolId: string,
  ids: string[],
): Promise<Map<string, Organizer[]>> {
  if (!ids.length) return new Map();
  const { data, error } = await supabase
    .from("event_organizers")
    .select("event_id, user_id")
    .in("event_id", ids);
  if (error) throw new Error(`Could not load the organizers: ${error.message}`);
  const users = [...new Set((data ?? []).map((o) => o.user_id))];
  const names = await namesOf(supabase, schoolId, users);
  const out = new Map<string, Organizer[]>();
  for (const o of data ?? []) {
    const list = out.get(o.event_id) ?? [];
    const person = names.get(o.user_id);
    list.push({
      userId: o.user_id,
      name: person?.name ?? null,
      gradYear: person?.gradYear ?? null,
    });
    out.set(o.event_id, list);
  }
  return out;
}

/** Names and classes of people at this school, as far as RLS lets the caller read their profile. */
export async function namesOf(
  supabase: Client,
  schoolId: string,
  users: string[],
): Promise<Map<string, { name: string; gradYear: number; profileId: string }>> {
  if (!users.length) return new Map();
  const { data, error } = await supabase
    .from("alumni_profiles")
    .select("id, user_id, first_name, preferred_name, last_name, grad_year")
    .eq("institution_id", schoolId)
    .in("user_id", users);
  if (error) throw new Error(`Could not load names: ${error.message}`);
  return new Map(
    (data ?? []).flatMap((p) =>
      p.user_id
        ? [
            [
              p.user_id,
              {
                name: `${p.preferred_name?.trim() || p.first_name} ${p.last_name}`,
                gradYear: p.grad_year,
                profileId: p.id,
              },
            ],
          ]
        : [],
    ),
  );
}

/** Who answered: everything for organizers and school admins, the visible "going" people for anyone else. */
export async function attendees(supabase: Client, id: string): Promise<Attendee[]> {
  const { data, error } = await supabase.rpc("event_attendees", { p_event: id });
  if (error) throw new Error(`Could not load who is coming: ${error.message}`);
  return (data ?? []).map((a) => ({
    userId: a.user_id,
    name: a.name,
    gradYear: a.grad_year,
    answer: a.answer,
    guests: a.guests,
    note: a.note,
    answeredAt: a.answered_at,
    visible: a.visible,
  }));
}

/** The caller's class, how many classmates can be found by it, and whether a reunion is planned (EVT-07). */
export async function classSummary(supabase: Client, schoolId: string) {
  const { data, error } = await supabase
    .rpc("my_class_summary", { p_inst: schoolId })
    .maybeSingle();
  if (error) throw new Error(`Could not load your class: ${error.message}`);
  return data as { grad_year: number; classmates: number; has_reunion: boolean } | null;
}

/** The invite list of an event (organizers and school admins only, by RLS). */
export async function invitesOf(supabase: Client, id: string): Promise<string[]> {
  const { data, error } = await supabase.from("event_invites").select("user_id").eq("event_id", id);
  if (error) throw new Error(`Could not load the invite list: ${error.message}`);
  return (data ?? []).map((i) => i.user_id);
}
