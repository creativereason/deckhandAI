import { describe, expect, it } from "vitest";
import { companySearches, executiveRecruiterSearch, searchNear } from "@/lib/people-searches";

const labels = (role: string, reportsTo: string[] = [], saved = false) => companySearches(role, reportsTo, saved).map((s) => s.label);

describe("companySearches", () => {
  it("offers recruiters and the People team when the role's area isn't known", () => {
    expect(labels("Chef")).toEqual(["All recruiters", "Head of People"]);
  });
  it("puts recruiters first, then leaders", () => {
    expect(labels("Director of Product Design")).toEqual(["Design recruiters", "All recruiters", "VP of Design", "Head of Design", "Head of People"]);
  });
  it("knows AI roles, but not every word with those letters", () => {
    expect(labels("Director, AI Enablement")).toEqual(["Technical recruiters", "All recruiters", "Head of AI", "VP of AI", "Head of People"]);
    expect(labels("Director of Aid")).toEqual(["All recruiters", "Head of People"]);
  });
  it("prefers who the posting says the role reports to, and keeps to two leaders", () => {
    expect(labels("Product Designer", ["Design Director", "design director"])).toEqual(["Design recruiters", "All recruiters", "design director", "VP of Design", "Head of People"]);
  });
  it("offers everyone only when the company is saved", () => {
    expect(labels("Chef", [], true)).toContain("Everyone");
    expect(labels("Chef")).not.toContain("Everyone");
  });
});

describe("executiveRecruiterSearch", () => {
  it.each(["VP of Design", "SVP, Design", "Head of Design", "Director of Design", "Chief Design Officer"])("is offered for %s", (role) => {
    expect(executiveRecruiterSearch(role)).toMatchObject({ label: "Executive recruiters for design", words: "executive recruiter design" });
  });
  it("is not offered for a role below that", () => {
    expect(executiveRecruiterSearch("Senior Product Designer")).toBeNull();
  });
  it("names no area when the role has none", () => {
    expect(executiveRecruiterSearch("Head of Kitchens")).toEqual({ label: "Executive recruiters", words: "executive recruiter" });
  });
});

describe("searchNear", () => {
  it("changes nothing without a place", () => {
    const search = { label: "VP", words: "VP of Design" };
    expect(searchNear(search, "")).toBe(search);
  });
  it("adds the city, outside the choices in a search that has them", () => {
    expect(searchNear({ label: "R", words: "recruiter", exact: 'recruiter OR "talent partner"' }, "St. Louis, MO"))
      .toEqual({ label: "R", words: "recruiter St. Louis", exact: '(recruiter OR "talent partner") "St. Louis"' });
    expect(searchNear({ label: "Everyone", words: "" }, "Austin")).toMatchObject({ words: "Austin", exact: "Austin" });
  });
});
