import { describe, expect, it } from "vitest";
import type { AccountState } from "@/lib/auth/home";
import { settingsGroups } from "@/lib/settings/rows";

const profile = { status: "active", onboardingComplete: true } as const;
const alumnus: AccountState = {
  membership: { role: "alumni", status: "active" },
  profile,
  request: "approved",
};
const admin: AccountState = {
  membership: { role: "school_admin", status: "active" },
  profile: null,
  request: null,
};
const adminAlsoAlumnus: AccountState = { ...admin, profile };
const applicant: AccountState = { membership: null, profile: null, request: "pending" };

const shape = (state: AccountState, messagesOn: boolean) =>
  settingsGroups(state, { messagesOn }).map((g) => [g.key, g.rows]);

describe("settingsGroups (docs/design/settings.md)", () => {
  it("gives an alumnus every row, Messages while the school has messages on", () => {
    expect(shape(alumnus, true)).toEqual([
      ["alerts", ["notifications", "messages"]],
      ["signIn", ["email", "password", "language"]],
      ["privacy", ["whoCanSeeMe", "downloadMyData", "deleteProfile"]],
    ]);
    expect(shape(alumnus, false)[0]).toEqual(["alerts", ["notifications"]]);
  });

  it("gives staff notifications and sign-in, and no message settings", () => {
    expect(shape(admin, true)).toEqual([
      ["alerts", ["notifications"]],
      ["signIn", ["email", "password", "language"]],
    ]);
  });

  it("adds the privacy rows for staff who are also alumni", () => {
    expect(shape(adminAlsoAlumnus, true)).toEqual([
      ["alerts", ["notifications"]],
      ["signIn", ["email", "password", "language"]],
      ["privacy", ["whoCanSeeMe", "downloadMyData", "deleteProfile"]],
    ]);
  });

  it("leaves someone who is not a member with sign-in only", () => {
    expect(shape(applicant, true)).toEqual([["signIn", ["email", "password", "language"]]]);
  });
});
