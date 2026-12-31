import { describe, expect, it } from "vitest";
import { checkedPeople } from "@/lib/find-people-check";
import { headlinePeople } from "@/lib/find-people-headlines";
import { parseNamed, type PeopleQuestion, type Source } from "@/lib/find-people-text";

const result = (title: string, text = "", over: Partial<Source> = {}): Source => ({ url: "https://www.linkedin.com/in/x1", title, text, ...over });
const read = (source: Source) => headlinePeople([source], "Harborline").map(({ name, title }) => [name, title]);
const question: PeopleQuestion = { company: "Harborline", role: "Design Director", reportsTo: [], site: null, near: "Austin, TX" };

describe("headlinePeople", () => {
  it("reads nobody from no results, or from pages that aren't profiles", () => {
    expect(headlinePeople([], "Harborline")).toEqual([]);
    expect(read(result("Ann Lee - Recruiter - Harborline", "", { url: "https://harborline.com/team" }))).toEqual([]);
  });
  it.each([
    ["Ann Lee - Recruiter - Harborline | LinkedIn", "", "Recruiter"],
    ["Ann Lee - Recruiter at Harborline | LinkedIn", "", "Recruiter at Harborline"],
    ["Ann Lee - Harborline, Talent Advisor | LinkedIn", "", "Talent Advisor"],
    ["Ann Lee - Talent Partner | Harborline", "", "Talent Partner"],
    ["Ann Lee - Executive Recruiter | LinkedIn", "Experience: Harborline · Location: Austin", "Executive Recruiter"],
    ["Ann Lee - Harborline | LinkedIn", "Location: Austin", ""],
  ])("reads %j", (title, text, job) => {
    expect(read(result(title, text))).toEqual([["Ann Lee", job]]);
  });
  it.each([
    ["Ann Lee - Recruiter - Fernwood | LinkedIn", "Used to work with Harborline"],
    ["Ann Lee - Fernwood | LinkedIn", "Experience: Fernwood"],
    ["Ann Lee - Recruiter | LinkedIn", "Experience: Harborlineworks · x"],
    ["Ann - Harborline | LinkedIn", ""],
    ["Harborline | LinkedIn", ""],
  ])("leaves out %j", (title, text) => {
    expect(read(result(title, text))).toEqual([]);
  });
});

describe("people whose job title isn't shown", () => {
  const show = (text: string, over: Partial<Source> = {}, near = question.near) => {
    const sources = [result("Ann Lee - Harborline | LinkedIn", text, over)];
    return checkedPeople(headlinePeople(sources, "Harborline"), sources, { ...question, near });
  };
  it("lists someone whose profile mentions recruiting, saying so", () => {
    expect(show("Talent acquisition leader · Experience: Harborline · Location: Denver")).toEqual([expect.objectContaining({
      name: "Ann Lee", title: "", location: "Denver", near: false, reason: "Their profile mentions recruiting, but this result doesn't show their job title",
    })]);
  });
  it("lists someone nearby who came up in the recruiter search, saying to check", () => {
    expect(show("Experience: Harborline · Location: Austin", { recruiterSearch: true })).toEqual([expect.objectContaining({
      title: "", near: true, reason: "Came up in a search for recruiters, but this result doesn't show their job title",
    })]);
  });
  it.each([
    ["they are elsewhere", "Experience: Harborline · Location: Denver", { recruiterSearch: true }],
    ["they came up in another search", "Experience: Harborline · Location: Austin", {}],
    ["they left", "Retired recruiter · Experience: Harborline · Location: Austin", { recruiterSearch: true }],
  ])("leaves someone out when %s", (_why, text, over) => {
    expect(show(text, over)).toEqual([]);
  });
  it("prefers an entry with a title, and lists at most two without one", () => {
    const sources = ["Ann", "Bea", "Cat", "Dee", "Eve"].map((first, i) => result(`${first} Lee - Harborline | LinkedIn`, "Recruiter · Location: Austin", { url: `https://www.linkedin.com/in/p${i}` }));
    const found = checkedPeople([{ name: "Ann Lee", title: "Recruiter", source: "1" }, ...headlinePeople(sources, "Harborline")], sources, question);
    expect(found.map((p) => p.title)).toEqual(["Recruiter", "", ""]);
  });
});

describe("someone in two results", () => {
  it("shows the one with their job title, whichever came first", () => {
    const sources = [result("Ann Lee - Harborline | LinkedIn", "Recruiter · Location: Austin"), result("Ann Lee - Executive Recruiter - Harborline | LinkedIn", "", { url: "https://www.linkedin.com/in/x2" })];
    expect(checkedPeople(headlinePeople(sources, "Harborline"), sources, question)).toEqual([expect.objectContaining({ title: "Executive Recruiter" })]);
  });
});

describe("parseNamed when the AI corrects itself", () => {
  it("uses its last list", () => {
    const first = '[{"name":"Ann Lee","title":"Wrong","source":"1"}]';
    expect(parseNamed(`\`\`\`json\n${first}\n\`\`\`\nWait, that's not right.\n[{"name":"Ann Lee","title":"Recruiter","source":"1"}]`)).toEqual([{ name: "Ann Lee", title: "Recruiter", source: "1" }]);
    expect(parseNamed(`${first} Correct output: []`)).toEqual([]);
  });
});
