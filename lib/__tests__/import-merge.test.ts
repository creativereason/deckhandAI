import { describe, expect, it } from "vitest";
import { parseAnswer, type Answer } from "@/lib/import-answer";
import { applyToConfig, applyToProfile } from "@/lib/import-apply";
import { mergeAnswers } from "@/lib/import-merge";
import { EMPTY_PICKS, selection, type BoardMatch, type Picks } from "@/lib/import-review";

const answer = (source: string, value: object): Answer => {
  const result = parseAnswer(JSON.stringify(value), source);
  if (!result.ok) throw new Error(result.error);
  return result.answer;
};
const job = (over: object = {}) => ({ company: "Fernwood Health", role: "Design Director", ...over });
const review = (answers: Answer[], existing = {}, picks: Partial<Picks> = {}, board: (BoardMatch | undefined)[] = []) => {
  const merged = mergeAnswers(answers, existing);
  return { merged, chosen: selection(merged, { ...EMPTY_PICKS, ...picks }, board) };
};

describe("mergeAnswers", () => {
  // Z
  it("finds nothing to save when the answer matches what is already there", () => {
    const { merged, chosen } = review([answer("ChatGPT", { titles: ["Head of Design"] })], { config: { preferences: { titles: ["head of design"] } } });
    expect(merged.matching).toEqual(["Target titles"]);
    expect(chosen.answers).toBe(0);
    expect(chosen.jobs).toEqual([]);
  });

  // M
  it("merges lists from several answers and says where each came from", () => {
    const { merged, chosen } = review([
      answer("ChatGPT", { targetCompanies: ["Harborline", "Fernwood Health Inc."] }),
      answer("Claude", { targetCompanies: ["Fernwood Health", "Tidewell"] }),
    ]);
    expect(merged.lists[0]).toMatchObject({ key: "targetCompanies", items: ["Harborline", "Fernwood Health Inc.", "Tidewell"], from: ["ChatGPT", "Claude"] });
    expect(chosen.changes.targetCompanies).toEqual(["Harborline", "Fernwood Health Inc.", "Tidewell"]);
  });

  it("saves nothing for a disagreement until the person picks", () => {
    const answers = [answer("ChatGPT", { minSalary: 185000 }), answer("Claude", { minSalary: 175000 })];
    expect(review(answers).chosen.changes.minSalary).toBeUndefined();
    expect(review(answers).merged.fields[0]).toMatchObject({ key: "minSalary", conflict: true });
    expect(review(answers, {}, { fields: { minSalary: "1" } }).chosen.changes.minSalary).toBe(175000);
  });

  it("keeps what the person entered unless they pick another value", () => {
    const answers = [answer("ChatGPT", { minSalary: 185000 })];
    const existing = { config: { preferences: { salary: { min_fte: 170000 } } } };
    const kept = review(answers, existing);
    expect(kept.merged.fields[0]).toMatchObject({ conflict: true, current: "$170,000" });
    expect(kept.chosen.answers).toBe(0);
    expect(review(answers, existing, { fields: { minSalary: "0" } }).chosen.changes.minSalary).toBe(185000);
  });

  it("makes the same job one job, and lets the person split it", () => {
    const answers = [answer("ChatGPT", { jobs: [job()] }), answer("Claude", { jobs: [job({ company: "Fernwood Health Inc." })] })];
    expect(review(answers).chosen.jobs).toHaveLength(1);
    expect(review(answers, {}, { split: ["j0"] }).chosen.jobs).toHaveLength(2);
  });

  it("leaves a possible match for the person to decide", () => {
    const answers = [answer("ChatGPT", { jobs: [job()] }), answer("Claude", { jobs: [job({ role: "Director of Design" })] })];
    const open = review(answers);
    expect(open.merged.jobs.map((g) => g.possibleOf)).toEqual([undefined, "j0"]);
    expect(open.chosen.jobs).toHaveLength(1);
    expect(review(answers, {}, { ticks: { j1: true } }).chosen.jobs[1]).toMatchObject({ role: "Director of Design", confirmed: true });
    expect(review(answers, {}, { combined: ["j1"] }).chosen.entries).toHaveLength(1);
  });

  it("asks which status is right when answers disagree", () => {
    const answers = [answer("ChatGPT", { jobs: [job({ status: "applied" })] }), answer("Claude", { jobs: [job({ status: "offer" })] })];
    expect(review(answers).chosen.jobs[0].status).toBeUndefined();
    expect(review(answers, {}, { jobFields: { "j0.status": "offer" } }).chosen.jobs[0].status).toBe("offer");
  });

  it("notes where each job came from", () => {
    expect(review([answer("ChatGPT", { jobs: [job({ status: "applied", date: "2026-11-18" })] })]).chosen.jobs[0])
      .toMatchObject({ status: "applied", date: "2026-11-18", url: "", notes: "Imported from ChatGPT. Status: applied. Date: 2026-11-18." });
  });

  // B
  it("skips a job that was removed unless the person asks to add it", () => {
    const answers = [answer("ChatGPT", { jobs: [job()] })];
    const board: BoardMatch[] = [{ match: "same", section: "passed", archived: true, company: "Fernwood Health", role: "Design Director" }];
    expect(review(answers, {}, {}, board).chosen.jobs).toEqual([]);
    expect(review(answers, {}, { ticks: { j0: true } }, board).chosen.jobs[0]).toMatchObject({ addAnyway: true });
  });

  it("leaves a possible board match unticked", () => {
    const board: BoardMatch[] = [{ match: "possible", section: "pending", archived: false, company: "Fernwood Health", role: "Director of Design" }];
    expect(review([answer("ChatGPT", { jobs: [job()] })], {}, {}, board).chosen.jobs).toEqual([]);
  });

  it("offers only work history the profile doesn't have", () => {
    const answers = [answer("ChatGPT", { workHistory: [{ company: "Acme", role: "Director" }, { company: "Beta", role: "Lead" }] })];
    const existing = { profile: { experience: [{ company: "Acme Inc.", role: "Director", start: "", end: null, bullets: [] }] } };
    expect(review(answers, existing).chosen.changes.roles.map((r) => r.company)).toEqual(["Beta"]);
  });
});

describe("roles the profile already has under a longer name", () => {
  const saved = (over: object = {}) => ({ company: "Harborline \u2014 Coastal Division", role: "Operations Manager", start: "2021-03", end: "2024-06", bullets: ["Led"], ...over });
  const roles = (workHistory: object[], experience = [saved()]) => review([answer("ChatGPT", { workHistory })], { profile: { experience } });

  // O
  it("knows the same title at the same company when only the division differs", () => {
    const { merged, chosen } = roles([{ company: "Harborline", role: "Operations Manager" }]);
    expect(merged.knownRoles).toBe(1);
    expect(chosen.changes.roles).toEqual([]);
  });

  // M
  it("leaves a different title at that company unticked when the dates overlap or are missing", () => {
    const { merged, chosen } = roles([
      { company: "Harborline (client: Tidewell)", role: "Design Lead", start: "2023", end: "2024" },
      { company: "Harborline (first stint)", role: "Co-founder" },
    ]);
    expect(chosen.changes.roles).toEqual([]);
    expect(merged.roles[0]).toMatchObject({ possibleOf: "profile", known: { company: "Harborline \u2014 Coastal Division", role: "Operations Manager" } });
  });

  // B
  it("offers an earlier job at that company, and one that starts as the saved one ends", () => {
    const { chosen } = roles([
      { company: "Harborline", role: "Designer", start: "2015-01", end: "2018-02" },
      { company: "Harborline", role: "Vice President", start: "2024-06", end: "present" },
    ]);
    expect(chosen.changes.roles.map((r) => r.role)).toEqual(["Designer", "Vice President"]);
  });

  it("keeps a hyphenated company name whole", () => {
    expect(roles([{ company: "Harborline-Tidewell", role: "Design Lead" }]).chosen.changes.roles).toHaveLength(1);
  });
});

describe("lists that already have something saved", () => {
  const existing = { config: { preferences: { titles: ["Manager Data Platform"] } }, profile: { writing_rules: ["Be brief."] } };

  it("ignores punctuation and word order when comparing titles", () => {
    expect(review([answer("ChatGPT", { titles: ["Manager, Data Platform", "Manager of Data Platform"] })], existing).merged.lists[0].items).toEqual([]);
  });

  it("adds only the new items the person ticks", () => {
    const answers = [answer("ChatGPT", { writingStyle: ["Keep it short.", "No jargon."] })];
    expect(review(answers, existing).chosen).toMatchObject({ answers: 0, changes: { writingStyle: [] } });
    expect(review(answers, existing, { ticks: { "writingStyle.1": true } }).chosen).toMatchObject({ answers: 1, changes: { writingStyle: ["No jargon."] } });
  });
});

describe("ticking a repeat", () => {
  const profile = { writing_rules: ["No sports metaphors in cover letters."], experience: [{ company: "Harborline \u2014 Growth", role: "Director", start: "2022", end: null, bullets: [] }] };
  const config = { preferences: { titles: ["Manager Data Platform"] } };
  const none = review([], {}).chosen.changes;

  it("never saves a second copy, whatever was ticked", () => {
    const changes = { ...none, writingStyle: ["No metaphors from sports", "No jargon"], titles: ["Manager, Data"], roles: [{ company: "Harborline", role: "Director", start: "", end: null, bullets: [] }] };
    expect(applyToProfile(profile, changes)).toEqual({ ...profile, writing_rules: [...profile.writing_rules, "No jargon"] });
    expect(applyToConfig(config, changes)).toEqual(config);
  });

  it("shows what a skipped item repeats, and offers only the rest", () => {
    const { merged } = review([answer("ChatGPT", { writingStyle: ["No metaphors from sports", "No jargon"] })], { profile });
    expect(merged.lists[0]).toMatchObject({ items: ["No jargon"], covered: [{ item: "No metaphors from sports", by: "No sports metaphors in cover letters." }] });
  });

  it("ignores a tick on a role that looks saved, until the person says it's a different one", () => {
    const answers = [answer("ChatGPT", { workHistory: [{ company: "Harborline", role: "Design Lead" }] })];
    expect(review(answers, { profile }, { ticks: { r0: true } }).chosen.changes.roles).toEqual([]);
    expect(review(answers, { profile }, { separate: ["r0"] }).chosen.changes.roles).toHaveLength(1);
  });

  it("keeps two stints with one title, and joins the same stint from two tools", () => {
    const stint = (start: string, end: string) => ({ company: "Tidewell", role: "Lead", start, end });
    const answers = [answer("ChatGPT", { workHistory: [stint("2010", "2012"), stint("2016", "2018")] }), answer("Claude", { workHistory: [stint("2016", "2018")] })];
    expect(review(answers).chosen.changes.roles).toHaveLength(2);
  });

  it("only offers a tracked job again when it was removed from the board", () => {
    const at = (archived: boolean): BoardMatch[] => [{ match: "same", section: "passed", archived, company: "Fernwood Health", role: "Design Director" }];
    const ticked = (archived: boolean) => review([answer("ChatGPT", { jobs: [job()] })], {}, { ticks: { j0: true } }, at(archived)).chosen.jobs;
    expect(ticked(false)).toEqual([]);
    expect(ticked(true)[0]).toMatchObject({ addAnyway: true });
  });
});

describe("the order of work history", () => {
  const role = (company: string, start: string) => ({ company, role: "Lead", start, end: null, bullets: [] });
  const none = review([], {}).chosen.changes;
  const order = (saved: string[][], added: string[][]) =>
    applyToProfile({ experience: saved.map(([c, s]) => role(c, s)) }, { ...none, roles: added.map(([c, s]) => role(c, s)) }).experience?.map((e) => e.company);

  it("puts new roles in by start date, newest first, with undated ones last", () => {
    expect(order([["Now", "2024-06"], ["Old", "2012"]], [["Unknown", ""], ["Oldest", "2003"], ["Middle", "2017-05"]])).toEqual(["Now", "Middle", "Old", "Oldest", "Unknown"]);
  });

  it("never reorders the roles already saved", () => {
    expect(order([["Old", "2012"], ["Now", "2024"]], [["Oldest", "2003"]])).toEqual(["Old", "Now", "Oldest"]);
  });
});

describe("applying the choices", () => {
  const changes = review([answer("ChatGPT", {
    titles: ["CTO"], minSalary: 200000, location: "Austin, TX", workPreference: "remote", targetCompanies: ["Harborline"],
    avoidCompanies: ["Gambleco"], dealBreakers: ["Ad tech"], strengths: ["Research"], writingStyle: ["Plain"],
    workHistory: [{ company: "Beta", role: "Lead" }],
  })], {}).chosen.changes;

  it("adds to config and keeps everything else", () => {
    const next = applyToConfig({ candidate: { name: "Ada" }, preferences: { titles: ["VP"], hide_passed: true } }, changes);
    expect(next).toMatchObject({
      candidate: { name: "Ada" }, search_companies: [{ company: "Harborline" }],
      preferences: { titles: ["VP", "CTO"], hide_passed: true, salary: { min_fte: 200000 }, deal_breakers: ["Ad tech"], avoid_companies: ["Gambleco"], locations: { hub_city: "Austin", hub_state: "TX", remote: true, hybrid: false } },
    });
  });

  it("adds to the profile without replacing it, and applying twice adds nothing", () => {
    const profile = { name: "Ada", writing_rules: ["No emoji"], strengthGroups: [{ label: "Skills", items: ["SQL"] }] };
    const once = applyToProfile(profile, changes);
    expect(once).toMatchObject({ name: "Ada", writing_rules: ["No emoji", "Plain"], strengthGroups: [{ label: "Skills", items: ["SQL"] }, { label: "Strengths", items: ["Research"] }] });
    expect(once.experience).toHaveLength(1);
    expect(applyToProfile(once, changes)).toEqual(once);
    const config = applyToConfig({}, changes);
    expect(applyToConfig(config, changes)).toEqual(config);
  });
});
