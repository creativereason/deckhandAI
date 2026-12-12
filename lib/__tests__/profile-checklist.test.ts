import { describe, expect, it } from "vitest";
import { profileChecklist, type ChecklistItem } from "@/lib/profile-checklist";

const byLabel = (items: ChecklistItem[]) => Object.fromEntries(items.map((i) => [i.label, i]));

describe("profileChecklist", () => {
  // Z — Zero: nothing filled in shows every required item as missing and the extras as optional
  it("marks an empty setup as missing, with education and writing rules optional", () => {
    const items = byLabel(profileChecklist({}, {}));
    expect(Object.keys(items)).toEqual(["Target titles", "Pay floor", "Location", "Headline and summary", "Strengths", "Work history", "Education", "Writing rules"]);
    expect(items["Target titles"]).toMatchObject({ status: "missing", detail: "None yet", usedFor: "fit scores" });
    expect(items["Pay floor"]).toMatchObject({ status: "missing", detail: "Not set" });
    expect(items["Location"]).toMatchObject({ status: "missing", detail: "Not set" });
    expect(items["Headline and summary"]).toMatchObject({ status: "missing", detail: "None yet" });
    expect(items["Work history"]).toMatchObject({ status: "missing", detail: "No roles yet" });
    expect(items["Education"]).toMatchObject({ status: "optional", detail: "Optional" });
    expect(items["Writing rules"]).toMatchObject({ status: "optional", detail: "Optional" });
  });

  // M — Many: a full setup reads as done, with counts and amounts
  it("summarizes a full setup", () => {
    const items = byLabel(profileChecklist(
      { preferences: { titles: ["Head of Design", "VP Design"], salary: { min_fte: 180000, min_contract_hourly: 90 }, locations: { remote: true, hybrid: true, hub_city: "St. Louis" } } },
      {
        title: "Design Director", summaryBullets: ["Leads teams."],
        strengthGroups: [{ label: "Skills", items: ["Design systems", "DesignOps"] }],
        experience: [{ company: "Acme", role: "Director", start: "2021-01", end: null, bullets: ["Built it."] }],
        education: [{ institution: "State U", degree: "BA", graduated: "2004" }],
        writing_rules: ["Active voice."],
      },
    ));
    expect(items["Target titles"]).toMatchObject({ status: "done", detail: "2 titles" });
    expect(items["Pay floor"]).toMatchObject({ status: "done", detail: "$180,000/yr, $90/hr" });
    expect(items["Location"]).toMatchObject({ status: "done", detail: "Remote or hybrid near St. Louis" });
    expect(items["Headline and summary"]).toMatchObject({ status: "done", detail: "Title and summary" });
    expect(items["Strengths"]).toMatchObject({ status: "done", detail: "2 strengths" });
    expect(items["Work history"]).toMatchObject({ status: "done", detail: "1 role" });
    expect(items["Education"]).toMatchObject({ status: "done", detail: "1 school" });
    expect(items["Writing rules"]).toMatchObject({ status: "done", detail: "1 rule" });
  });

  // B — Boundary: half-filled items read as partial and say what's missing
  it("marks half-filled items as partial", () => {
    const items = byLabel(profileChecklist(
      { preferences: { titles: ["Lead"], salary: { min_fte: 0, min_contract_hourly: 75 }, locations: { remote: false, hybrid: true, hub_city: "" } } },
      {
        title: "Lead",
        experience: [
          { company: "Acme", role: "Lead", start: "", end: null, bullets: [] },
          { company: "Beta", role: "Designer", start: "", end: null, bullets: ["Did it."] },
        ],
      },
    ));
    expect(items["Target titles"].detail).toBe("1 title");
    expect(items["Pay floor"].detail).toBe("$75/hr");
    expect(items["Location"]).toMatchObject({ status: "missing", detail: "Not set" });
    expect(items["Headline and summary"]).toMatchObject({ status: "partial", detail: "No summary yet" });
    expect(items["Work history"]).toMatchObject({ status: "partial", detail: "2 roles, 1 without bullets" });
  });

  it("asks for a title when only the summary is there", () => {
    const items = byLabel(profileChecklist({}, { summaryBullets: ["Leads teams."] }));
    expect(items["Headline and summary"]).toMatchObject({ status: "partial", detail: "No title yet" });
  });
});
