"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { openSchoolConversation } from "@/app/messages/actions";
import type { MessagesStrings } from "@/lib/messages/format";
import { buttonVariants } from "@/components/ui/button";
import { ActionsMenu, type MenuAction } from "./ActionsMenu";
import { INBOX_SEARCH_ID } from "./InboxSearch";

/**
 * The inbox's "New" button (docs/design/messages.md §2): a menu with "Message the school" (alumni), "New message"
 * (alumni, where messages between alumni are on: it moves to the search, which finds people to message) and
 * "New group" (those who may create one). Each item is shown only when the database would allow it.
 */
export function NewMenu({
  school,
  direct,
  group,
  t,
}: {
  school: boolean;
  direct: boolean;
  group: boolean;
  t: MessagesStrings;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();

  const actions: MenuAction[] = [
    ...(direct
      ? [
          {
            key: "direct",
            label: t.newMessage,
            onSelect: () => {
              const input = document.getElementById(INBOX_SEARCH_ID) as HTMLInputElement | null;
              input?.scrollIntoView({ block: "center" });
              // After the menu closes and gives focus back to its button.
              window.setTimeout(() => input?.focus(), 0);
            },
          },
        ]
      : []),
    ...(group
      ? [{ key: "group", label: t.newGroup, onSelect: () => router.push("/messages/new") }]
      : []),
    ...(school
      ? [
          {
            key: "school",
            label: t.messageSchool,
            onSelect: () => start(() => openSchoolConversation(new FormData())),
          },
        ]
      : []),
  ];
  if (actions.length === 0) return null;

  return (
    <ActionsMenu
      label={t.new}
      actions={actions}
      icon={
        <>
          {pending ? (
            <Loader2 size={16} aria-hidden className="animate-spin" />
          ) : (
            <Plus size={16} aria-hidden />
          )}
          {t.new}
        </>
      }
      buttonClassName={buttonVariants({
        size: "sm",
        className: "size-auto h-9 hover:text-primary-foreground",
      })}
    />
  );
}
