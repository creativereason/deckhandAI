import { describe, expect, it } from "vitest";
import { emptyEducation, emptyExperience, hasProfileContent, normalizeProfile, removeAt, replaceAt, withoutEmptyRows } from "@/lib/profile-edit";

describe("replaceAt and removeAt", () => {
  // Z — Zero: a missing list behaves like an empty one
  it("treats a missing list as empty", () => {
    expect(replaceAt<{ a: number }>(undefined, 0, { a: 1 })).toEqual([]);
    expect(removeAt(undefined, 0)).toEqual([]);
  });

  // O — One: only the named item changes, and the original list is untouched
  it("changes or removes only the named item", () => {
    const list = [{ a: 1, b: "x" }, { a: 2, b: "y" }];
    expect(replaceAt(list, 1, { a: 3 })).toEqual([{ a: 1, b: "x" }, { a: 3, b: "y" }]);
    expect(removeAt(list, 0)).toEqual([{ a: 2, b: "y" }]);
    expect(list).toHaveLength(2);
  });
});

describe("empty rows", () => {
  it("starts a new role with one blank bullet and a school with blank fields", () => {
    expect(emptyExperience()).toEqual({ company: "", role: "", start: "", end: null, bullets: [""] });
    expect(emptyEducation()).toEqual({ institution: "", degree: "", graduated: "" });
  });
});

describe("normalizeProfile", () => {
  // I — Interface: older profiles move onto grouped strengths and summary bullets
  it("moves flat strengths and a summary paragraph onto the editor fields", () => {
    const result = normalizeProfile({ strengths: ["A", "B"], summary: "- One\n- Two" });
    expect(result.strengthGroups).toEqual([{ label: "Strengths", items: ["A", "B"] }]);
    expect(result.summaryBullets).toEqual(["One", "Two"]);
  });

  // B — Boundary: fields already on the new shape stay as they are
  it("keeps groups and bullets that already exist", () => {
    const profile = { strengths: ["A"], strengthGroups: [{ label: "Tools", items: ["Figma"] }], summary: "x", summaryBullets: ["y"] };
    expect(normalizeProfile(profile)).toBe(profile);
  });
});

describe("hasProfileContent", () => {
  it("is false for an empty profile and empty lists", () => {
    expect(hasProfileContent({})).toBe(false);
    expect(hasProfileContent({ name: "", experience: [] })).toBe(false);
  });

  it("is true once any field has something in it", () => {
    expect(hasProfileContent({ title: "Head of Design" })).toBe(true);
    expect(hasProfileContent({ writing_rules: ["Active voice"] })).toBe(true);
  });
});

describe("withoutEmptyRows", () => {
  // M — Many: blank roles, bullets, schools, groups and rules all drop out
  it("drops rows and bullets left blank", () => {
    const result = withoutEmptyRows({
      experience: [{ company: "Acme", role: "Lead", start: "2020-01", end: null, bullets: ["Shipped it", " "] }, emptyExperience()],
      education: [emptyEducation(), { institution: "State U", degree: "BA", graduated: "2004" }],
      strengthGroups: [{ label: "Skills", items: [] }, { label: "Tools", items: ["Figma"] }],
      writing_rules: ["", "No em dashes"],
    });
    expect(result.experience).toEqual([{ company: "Acme", role: "Lead", start: "2020-01", end: null, bullets: ["Shipped it"] }]);
    expect(result.education).toEqual([{ institution: "State U", degree: "BA", graduated: "2004" }]);
    expect(result.strengthGroups).toEqual([{ label: "Tools", items: ["Figma"] }]);
    expect(result.writing_rules).toEqual(["No em dashes"]);
  });

  it("leaves missing lists missing", () => {
    expect(withoutEmptyRows({ name: "Ada" })).toEqual({ name: "Ada", experience: undefined, education: undefined, strengthGroups: undefined, writing_rules: undefined });
  });
});
