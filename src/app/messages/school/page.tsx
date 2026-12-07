import { redirect } from "next/navigation";
import { requireMessages } from "@/lib/messages/server";

// "Contact the alumni office" in the nav bar (ADR 0026): a link can't post a form, so this address opens the
// alumnus's conversation with the school inbox, creating it the first time, and goes there. start_school_conversation
// returns the one conversation each alumnus has, so opening this twice changes nothing.
export default async function SchoolConversation() {
  const { supabase, school } = await requireMessages("/messages/school");
  const { data, error } = await supabase.rpc("start_school_conversation", { p_inst: school.id });
  if (error || !data) redirect("/messages?error=forbidden");
  redirect(`/messages/${data}`);
}
