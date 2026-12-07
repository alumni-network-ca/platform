import { describe, expect, it } from "vitest";
import { adminSections } from "@/lib/admin/sections";
describe("school console navigation", () => {
  it("shows eight admin sections in canvas order", () => {
    expect(adminSections(() => true, 3).map((s) => s.key)).toEqual([
      "dashboard",
      "approvals",
      "alumni",
      "templates",
      "posts",
      "staff",
      "schoolPage",
      "audit",
      "settings",
    ]);
  });
  it("shows four reviewer sections and the badge", () => {
    const read = new Set(["metrics.read", "requests.read", "records.read", "audit.read"]);
    const sections = adminSections((key) => read.has(key), 7);
    expect(sections.map((s) => s.key)).toEqual(["dashboard", "approvals", "alumni", "audit"]);
    expect(sections[1]?.badge).toBe(7);
  });
  it("gives alumni no sections", () => expect(adminSections(() => false, 9)).toEqual([]));
  it("lists reported messages for moderators only while the school has messages on", () => {
    expect(adminSections(() => true, 0).some((s) => s.key === "messageReports")).toBe(false);
    const sections = adminSections(() => true, 0, 2);
    expect(sections.find((s) => s.key === "messageReports")?.badge).toBe(2);
    const reviewer = new Set(["metrics.read", "messages.school"]);
    expect(adminSections((key) => reviewer.has(key), 0, 2).map((s) => s.key)).toEqual([
      "dashboard",
    ]);
  });
});
