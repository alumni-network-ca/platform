"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ellipsis } from "lucide-react";
import {
  addMembers,
  leaveGroup,
  removeMember,
  setAdmin,
  updateGroup,
} from "@/app/messages/actions";
import { format } from "@/lib/i18n";
import {
  errorKey,
  initials,
  type ConversationHeader,
  type MessagesStrings,
} from "@/lib/messages/format";
import type { Database } from "@/lib/database.types";
import { Avatar } from "@/components/alumni/parts";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ActionsMenu } from "./ActionsMenu";
import { PeoplePicker, type Person } from "./PeoplePicker";

type Member = Database["public"]["Functions"]["group_members"]["Returns"][number];
type Ask = { kind: "remove"; member: Member } | { kind: "leave" } | null;

export function GroupInfo({
  group,
  members,
  t,
}: {
  group: ConversationHeader;
  members: Member[];
  t: MessagesStrings;
}) {
  const router = useRouter();
  const admin = group.is_admin;
  const [name, setName] = useState(group.title);
  const [description, setDescription] = useState(group.description ?? "");
  const [announcements, setAnnouncements] = useState(group.announcements_only);
  const [adding, setAdding] = useState<Person[]>([]);
  const [ask, setAsk] = useState<Ask>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<keyof MessagesStrings["errors"] | null>(null);
  const [pending, start] = useTransition();
  const returnFocus = useRef<HTMLElement | null>(null);

  const run = (
    action: () => Promise<{ ok: boolean; error?: keyof MessagesStrings["errors"] }>,
    done?: string,
  ) =>
    start(async () => {
      setError(null);
      setStatus(null);
      const result = await action();
      if (!result.ok) setError(result.error ?? errorKey(undefined));
      else {
        if (done) setStatus(done);
        router.refresh();
      }
    });

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <Alert variant="error" role="alert">
          {t.errors[error]}
        </Alert>
      )}
      {status && (
        <p role="status" className="text-sm text-muted-foreground">
          {status}
        </p>
      )}

      {admin ? (
        <form
          className="flex flex-col gap-4 rounded-lg border bg-card p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            run(
              () =>
                updateGroup(group.id, {
                  name: name.trim(),
                  description,
                  announcementsOnly: announcements,
                }),
              t.group.saved,
            );
          }}
        >
          <h2 className="text-lg font-bold">{t.group.edit}</h2>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="info-name">{t.group.name}</Label>
            <Input
              id="info-name"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="info-description">{t.group.description}</Label>
            <Textarea
              id="info-description"
              maxLength={200}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="min-h-16"
            />
          </div>
          <Switch on={announcements} label={t.group.announcements} onChange={setAnnouncements} />
          <div className="flex justify-end">
            <Button type="submit" disabled={pending || !name.trim()}>
              {t.save}
            </Button>
          </div>
        </form>
      ) : (
        group.description && <p className="text-muted-foreground">{group.description}</p>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{format(t.members, { count: members.length })}</h2>
        {admin && (
          <div className="flex flex-col gap-2 rounded-lg border bg-card p-4">
            <h3 className="font-semibold">{t.group.addPeople}</h3>
            <PeoplePicker
              selected={adding}
              onChange={setAdding}
              exclude={members.map((m) => m.user_id)}
              t={t}
            />
            {adding.length > 0 && (
              <div className="flex justify-end">
                <Button
                  disabled={pending}
                  onClick={() => {
                    const users = adding.map((p) => p.user_id);
                    run(async () => {
                      const result = await addMembers(group.id, users);
                      if (result.ok) setAdding([]);
                      return result;
                    }, t.group.saved);
                  }}
                >
                  {t.group.add}
                </Button>
              </div>
            )}
          </div>
        )}
        <ul className="flex flex-col divide-y rounded-lg border bg-card">
          {members.map((member) => (
            <li key={member.user_id} className="flex items-center gap-3 px-4 py-3">
              <Avatar initials={initials(member.name || "?")} size="sm" />
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <span className="truncate font-semibold">
                  {member.name || t.formerMember}
                  {member.is_me && (
                    <span className="font-normal text-muted-foreground"> ({t.group.you})</span>
                  )}
                </span>
                {member.is_admin && (
                  <span className="rounded-full bg-primary-tint px-2 py-0.5 text-xs font-semibold text-primary">
                    {t.group.admin}
                  </span>
                )}
              </span>
              {admin && !member.is_me && (
                <ActionsMenu
                  label={`${t.more}: ${member.name}`}
                  icon={<Ellipsis size={18} aria-hidden />}
                  actions={[
                    {
                      key: "admin",
                      label: member.is_admin ? t.group.removeAdmin : t.group.makeAdmin,
                      onSelect: () =>
                        run(() => setAdmin(group.id, member.user_id, !member.is_admin)),
                    },
                    {
                      key: "remove",
                      label: t.group.removeMember,
                      danger: true,
                      onSelect: () => setAsk({ kind: "remove", member }),
                    },
                  ]}
                />
              )}
            </li>
          ))}
        </ul>
      </section>

      {!group.as_staff && (
        <div>
          <Button
            variant="secondary"
            className="text-destructive"
            onClick={() => setAsk({ kind: "leave" })}
          >
            {t.leave}
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={ask?.kind === "remove"}
        onOpenChange={(open) => !open && setAsk(null)}
        title={ask?.kind === "remove" ? format(t.group.removeTitle, { name: ask.member.name }) : ""}
        confirmLabel={t.group.removeMember}
        cancelLabel={t.cancel}
        destructive
        returnFocus={returnFocus}
        onConfirm={() => {
          if (ask?.kind === "remove") run(() => removeMember(group.id, ask.member.user_id));
        }}
      />
      <ConfirmDialog
        open={ask?.kind === "leave"}
        onOpenChange={(open) => !open && setAsk(null)}
        title={t.leaveTitle}
        description={t.leaveBody}
        confirmLabel={t.leave}
        cancelLabel={t.cancel}
        destructive
        onConfirm={() => run(() => leaveGroup(group.id))}
      />
    </div>
  );
}
