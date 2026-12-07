import { MessageCircle } from "lucide-react";
import { format } from "@/lib/i18n";
import type { MessagesStrings } from "@/lib/messages/format";
import { cn } from "@/lib/utils";
import { frame } from "@/components/alumni/parts";
import { EmptyState } from "@/components/EmptyState";

/** What an old link to Messages shows while the school has them off (docs/design/messages.md §6b). */
export function MessagesOff({ school, t }: { school: string; t: MessagesStrings }) {
  return (
    <main className={cn(frame.stack, "max-w-[760px] pb-16")}>
      <EmptyState icon={MessageCircle} title={t.title}>
        {format(t.off, { school })}
      </EmptyState>
    </main>
  );
}
