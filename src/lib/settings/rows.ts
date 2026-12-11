// Which rows the settings page shows (docs/design/settings.md). Pure, so every kind of account is unit-tested;
// each row opens a screen that already exists, and only where that screen's guard lets the person in.
import { canOpen, type AccountState } from "@/lib/auth/home";

export type SettingsRowKey =
  | "notifications"
  | "messages"
  | "email"
  | "password"
  | "language"
  | "whoCanSeeMe"
  | "downloadMyData"
  | "deleteProfile";

export type SettingsGroup = { key: "alerts" | "signIn" | "privacy"; rows: SettingsRowKey[] };

/** Where each row goes; language switches in place. */
export const settingsHref: Record<Exclude<SettingsRowKey, "language">, string> = {
  notifications: "/notifications/settings",
  messages: "/messages/settings",
  email: "/account/email",
  password: "/account/password",
  whoCanSeeMe: "/me/visibility",
  downloadMyData: "/me#your-data",
  deleteProfile: "/me/delete",
};

export function settingsGroups(state: AccountState, { messagesOn }: { messagesOn: boolean }) {
  const opens = (key: Exclude<SettingsRowKey, "language">) => canOpen(state, settingsHref[key]);
  const groups: SettingsGroup[] = [
    {
      key: "alerts",
      rows: [
        opens("notifications") && "notifications",
        // Message settings are for alumni; staff are reached through the school inbox (messages.md §6a).
        messagesOn && state.membership?.role === "alumni" && opens("messages") && "messages",
      ].filter((row): row is SettingsRowKey => !!row),
    },
    { key: "signIn", rows: ["email", "password", "language"] },
    {
      key: "privacy",
      rows: (["whoCanSeeMe", "downloadMyData", "deleteProfile"] as const).filter(opens),
    },
  ];
  return groups.filter((group) => group.rows.length > 0);
}
