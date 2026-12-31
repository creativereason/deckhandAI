import { describe, expect, it } from "vitest";
import {
  contactCompanyKey, findMatch, formatDay, isLinkedInProfile, linkedInHref, linkedInSearchUrl,
  matchContact, normalizeLink, normalizePersonName,
} from "@/lib/contacts";

const priya = { companyKey: "harborline", name: "Priya Raman", title: "Senior Recruiter", link: "https://www.linkedin.com/in/priya-example" };
const candidate = (over: Partial<typeof priya> = {}) => ({ ...priya, link: "", ...over });

describe("normalizePersonName", () => {
  it("returns an empty string for an empty name", () => {
    expect(normalizePersonName("")).toBe("");
  });
  it("ignores case, extra spaces, punctuation and accents", () => {
    expect(normalizePersonName("  Tomás   O'Reyes, ")).toBe(normalizePersonName("tomas oreyes"));
  });
  it("keeps letters outside the Latin alphabet", () => {
    expect(normalizePersonName("Анна Ким")).toBe("анна ким");
  });
});

describe("normalizeLink", () => {
  it("returns an empty string for no link", () => {
    expect(normalizeLink("")).toBe("");
  });
  it("ignores protocol, www, trailing slash, query and hash", () => {
    expect(normalizeLink("http://www.example.com/team/?a=1#x")).toBe(normalizeLink("https://example.com/team"));
  });
  it("ignores LinkedIn country subdomains", () => {
    expect(normalizeLink("https://uk.linkedin.com/in/Priya-Example/")).toBe(normalizeLink("https://linkedin.com/in/priya-example"));
  });
});

describe("matchContact", () => {
  it("returns null when there are no contacts", () => {
    expect(matchContact(candidate(), [])).toBeNull();
  });
  it("returns same for an equal link even when the name differs", () => {
    expect(matchContact(candidate({ name: "P. R.", link: "linkedin.com/in/priya-example" }), [priya])).toBe("same");
  });
  it("returns null for two people listed on the same team page", () => {
    const team = "https://example.com/team";
    expect(matchContact(candidate({ name: "Jonah Feld", link: team }), [{ ...priya, link: team }])).toBeNull();
  });
  it("returns same for an equal name on the same page, whatever the title", () => {
    const team = "https://example.com/team";
    expect(matchContact(candidate({ title: "Recruiter", link: team }), [{ ...priya, link: team }])).toBe("same");
  });
  it("returns same for an equal name and title when one side has no link", () => {
    expect(matchContact(candidate({ name: "priya  raman", title: "senior recruiter" }), [priya])).toBe("same");
  });
  it("returns possible for an equal name and title when the links differ", () => {
    expect(matchContact(candidate({ link: "https://example.com/other" }), [priya])).toBe("possible");
  });
  it("returns possible for an equal name with another title", () => {
    expect(matchContact(candidate({ title: "Designer" }), [priya])).toBe("possible");
  });
  it("ignores contacts at another company", () => {
    expect(matchContact(candidate({ companyKey: "tidewell" }), [priya])).toBeNull();
  });
  it("names a same contact ahead of a possible one", () => {
    const namesake = { ...priya, title: "Designer", link: "" };
    expect(findMatch(candidate(), [namesake, priya])).toEqual({ kind: "same", contact: priya });
  });
});

describe("contactCompanyKey", () => {
  it("treats spellings of one company as the same", () => {
    expect(contactCompanyKey("The Harborline, Inc.")).toBe(contactCompanyKey("harborline"));
  });
  it("never returns an empty key for a company with a name", () => {
    expect(contactCompanyKey("Company")).toBe("company");
  });
});

describe("LinkedIn links", () => {
  it("builds a people search for the words and company", () => {
    expect(linkedInSearchUrl("VP of Design", "Harborline")).toBe("https://www.linkedin.com/search/results/people/?keywords=VP%20of%20Design%20Harborline");
  });
  it("counts only a linkedin.com profile as a profile", () => {
    expect(isLinkedInProfile("https://uk.linkedin.com/in/priya-example")).toBe(true);
    expect(isLinkedInProfile("https://linkedin.com.example.com/in/priya")).toBe(false);
    expect(isLinkedInProfile("https://www.linkedin.com/company/harborline")).toBe(false);
  });
  it("opens the profile when there is one and a search otherwise", () => {
    expect(linkedInHref(priya, "Harborline")).toBe(priya.link);
    expect(linkedInHref({ name: "Jonah Feld", link: "https://example.com/j" }, "Harborline")).toContain("keywords=Jonah%20Feld%20Harborline");
  });
});

describe("formatDay", () => {
  it("shows a date-only value without shifting it", () => {
    expect(formatDay("2026-12-01", "2026-12-30")).toBe("Dec 1");
  });
  it("adds the year when it isn't this year", () => {
    expect(formatDay("2025-12-31", "2026-12-30")).toBe("Dec 31, 2025");
  });
});
