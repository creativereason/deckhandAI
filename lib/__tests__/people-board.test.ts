import { describe, expect, it } from "vitest";
import type { Contact } from "@/lib/contacts";
import type { AppliedJob, JobsData, ProspectJob } from "@/lib/jobs";
import { boardCompanies, contactsLine, matchesSearch, passesFilter, rolesLine, withContacts } from "@/lib/people-board";

const base = { salary: "", notes: "", url: "" };
const applied = (company: string, status: string, role = "Designer") => ({ ...base, company, role, status, date: "" }) as AppliedJob;
const prospect = (company: string, fit?: string, role = "Designer") => ({ ...base, company, role, fit }) as ProspectJob;
const board = (over: Partial<JobsData> = {}): JobsData => ({ applied: [], prospect: [], local: [], staffing: [], passed: [], ...over }) as JobsData;
const contact = (name: string, over: Partial<Contact> = {}): Contact => ({
  id: name, createdAt: "", companyKey: "harborline", company: "Harborline", name, title: "", link: "", note: "", reason: "",
  sourceUrl: "", sourceLabel: "", origin: "you", jobId: null, messagedOn: null, ...over,
});
const names = (data: JobsData) => boardCompanies(data).map((c) => c.company);

describe("boardCompanies", () => {
  it("lists nothing for an empty board", () => expect(boardCompanies(board())).toEqual([]));

  it("lists companies with a prospect or open application, not declined, passed or waiting in the inbox", () => {
    expect(names(board({
      applied: [applied("Open", "applied"), applied("Closed", "declined")], prospect: [prospect("Maybe")], local: [prospect("Near")], staffing: [prospect("Agency")],
      passed: [{ ...base, company: "Passed", role: "Designer" }] as unknown as JobsData["passed"], pending: [{ ...base, company: "Inbox", role: "Designer" }] as unknown as JobsData["pending"],
    }))).toEqual(["Open", "Agency", "Maybe", "Near"]);
  });

  it("puts the furthest along first, then the best fit, then by name", () => {
    expect(names(board({
      applied: [applied("Sent", "applied"), applied("Offer", "offer"), applied("Odd", "on hold"), applied("Talks", "interview")],
      prospect: [prospect("Weak", "weak"), prospect("Zed", "strong"), prospect("Abe", "strong")],
    }))).toEqual(["Offer", "Talks", "Sent", "Odd", "Abe", "Zed", "Weak"]);
  });

  it("joins one company's jobs under any spelling, furthest along first", () => {
    const [company, ...others] = boardCompanies(board({ applied: [applied("Harborline, Inc.", "interview", "Director")], prospect: [prospect("The Harborline", "good", "Manager")] }));
    expect(others).toEqual([]);
    expect(company).toMatchObject({ key: "harborline", company: "Harborline, Inc." });
    expect(company.jobs.map((j) => j.role)).toEqual(["Director", "Manager"]);
  });

  it("skips a job with no company name", () => expect(names(board({ prospect: [prospect(" ")] }))).toEqual([]));
});

describe("filters and search", () => {
  const [harborline, tidewell] = withContacts(
    boardCompanies(board({ prospect: [prospect("Harborline", "strong", "Head of UX"), prospect("Tidewell", "good")] })),
    [contact("Zoë Raman", { title: "Senior Recruiter", messagedOn: "2026-12-30" }), contact("Someone Else", { companyKey: "not-on-board" })],
  );
  it("finds companies with nobody yet, or somebody not messaged", () => {
    expect([harborline, tidewell].map((c) => passesFilter(c, "none"))).toEqual([false, true]);
    expect([harborline, tidewell].map((c) => passesFilter(c, "not-messaged"))).toEqual([false, false]);
    expect(passesFilter({ ...harborline, contacts: [contact("Bo Diaz")] }, "not-messaged")).toBe(true);
  });
  it.each(["", "harbor", "head of ux", "zoe", "RECRUITER"])("matches %j", (search) => expect(matchesSearch(harborline, search)).toBe(true));
  it("doesn't match another company's people", () => expect(matchesSearch(tidewell, "zoe")).toBe(false));
});

describe("row text", () => {
  it("names up to three contacts and counts the rest", () => {
    expect(contactsLine([])).toBe("No contacts yet");
    expect(contactsLine([contact("Ann Lee", { title: "Recruiter" }), contact("Bo Diaz")])).toBe("Ann Lee, Recruiter · Bo Diaz");
    expect(contactsLine(["A", "B", "C", "D", "E"].map((n) => contact(n)))).toBe("A · B · C · 2 more");
  });
  it("names the first role and counts the rest", () => {
    const [one] = boardCompanies(board({ prospect: [prospect("H", "good", "Director")] }));
    expect(rolesLine(one.jobs)).toBe("Director");
    expect(rolesLine([...one.jobs, ...one.jobs, ...one.jobs])).toBe("Director, and 2 more");
  });
});
