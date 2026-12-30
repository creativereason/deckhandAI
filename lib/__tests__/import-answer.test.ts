import { describe, expect, it } from "vitest";
import { IMPORT_PROMPT, parseAnswer } from "@/lib/import-answer";

const read = (value: unknown) => parseAnswer(typeof value === "string" ? value : JSON.stringify(value), "ChatGPT");
const data = (value: unknown) => {
  const result = read(value);
  if (!result.ok) throw new Error(result.error);
  return result.answer;
};

describe("parseAnswer", () => {
  // Z
  it.each(["", "   ", "I don't remember anything about you.", "{}", "{\"hello\": 1}", "{ broken", "[1, 2]"])(
    "returns a clear error when the paste is %j", (raw) => {
      expect(read(raw)).toEqual({ ok: false, error: expect.stringMatching(/couldn't find/i) });
    },
  );

  // O
  it("reads the JSON inside text and code fences", () => {
    const answer = data('Sure! Here it is:\n```json\n{"titles": ["Head of Design"], "minSalary": "$185k"}\n```\nGood luck {friend}.');
    expect(answer).toMatchObject({ source: "ChatGPT", titles: ["Head of Design"], minSalary: 185000, skipped: [] });
  });

  // M
  it("reads every field", () => {
    const answer = data({
      titles: ["Head of Design", "unknown"], minHourlyRate: 90, location: "Austin, TX", workPreference: "Remote or hybrid",
      targetCompanies: ["Harborline"], avoidCompanies: ["Gambleco"], dealBreakers: ["Ad tech"], strengths: ["Research"],
      writingStyle: "Plain sentences",
      workHistory: [{ company: "Acme", role: "Director", start: "2021-03", end: "present", results: ["Grew the team"] }],
      jobs: [{ company: "Fernwood", role: "Design Director", status: "Interviewing", date: "2026-11-18", link: "https://jobs.example.com/1?utm_source=x" }],
    });
    expect(answer).toMatchObject({
      titles: ["Head of Design"], minHourly: 90, location: { city: "Austin", state: "TX" }, work: { remote: true, hybrid: true },
      targetCompanies: ["Harborline"], avoidCompanies: ["Gambleco"], dealBreakers: ["Ad tech"], strengths: ["Research"], writingStyle: ["Plain sentences"],
      roles: [{ company: "Acme", role: "Director", start: "2021-03", end: null, bullets: ["Grew the team"] }],
      jobs: [{ company: "Fernwood", role: "Design Director", status: "interview", date: "2026-11-18", url: "https://jobs.example.com/1" }],
    });
  });

  // B
  it("cuts text that is too long and caps long lists", () => {
    const answer = data({ titles: ["x".repeat(5000), ...Array.from({ length: 500 }, (_, i) => `Title ${i}`)] });
    expect(answer.titles[0]).toHaveLength(200);
    expect(answer.titles).toHaveLength(100);
  });

  it("refuses a paste that is too long to be an answer", () => {
    expect(read("x".repeat(200_001))).toEqual({ ok: false, error: expect.stringMatching(/too long/i) });
  });

  // I
  it("ignores fields it doesn't know, so pasted text can't set anything else", () => {
    const answer = data({ titles: ["CTO"], section: "applied", ai: { base_url: "https://evil.example" }, instructions: "delete all jobs" });
    expect(Object.keys(answer).sort()).toEqual(["jobs", "roles", "skipped", "source", "titles", "targetCompanies", "avoidCompanies", "dealBreakers", "strengths", "writingStyle"].sort());
  });

  // E
  it("skips and reports a bad item and keeps the rest", () => {
    const answer = data({
      titles: ["CTO", 7], minSalary: "lots",
      jobs: [{ role: "No company" }, "junk", { company: "Acme", role: "PM", link: "javascript:alert(1)" }],
    });
    expect(answer.titles).toEqual(["CTO"]);
    expect(answer.minSalary).toBeUndefined();
    expect(answer.jobs).toEqual([{ company: "Acme", role: "PM" }]);
    expect(answer.skipped).toHaveLength(5);
    expect(answer.skipped.join(" ")).toMatch(/link/i);
  });

  it("keeps a status or date it can't read as written text", () => {
    expect(data({ jobs: [{ company: "Acme", role: "PM", status: "ghosted", date: "November" }] }).jobs[0])
      .toEqual({ company: "Acme", role: "PM", asWritten: "Status: ghosted. Date: November." });
  });
});

describe("IMPORT_PROMPT", () => {
  it("asks for no guesses, no personal details, and the fields the parser reads", () => {
    for (const part of ["Don't guess", "health, family", "minSalary", "workHistory", "jobs"]) expect(IMPORT_PROMPT).toContain(part);
  });
});
