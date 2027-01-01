import { describe, expect, it } from "vitest";
import { checkedPeople } from "@/lib/find-people-check";
import type { NamedPerson, PeopleQuestion, Source } from "@/lib/find-people-text";

const question: PeopleQuestion = { company: "Harborline", role: "Director of Product Design", reportsTo: [], site: null };
const profile = (name: string, title: string, over: Partial<Source> = {}): Source => ({
  url: `https://www.linkedin.com/in/${name.toLowerCase().replace(/\W+/g, "-")}`, title: `${name} - ${title} - Harborline | LinkedIn`, text: "", ...over,
});
const listed = (name: string, title: string, source = "1"): NamedPerson => ({ name, title, source });
const names = (people: { name: string }[]) => people.map((p) => p.name);

describe("checkedPeople", () => {
  it("finds nobody in an empty answer", () => {
    expect(checkedPeople([], [], question)).toEqual([]);
  });
  it("shows a recruiter named in a search result, with their profile", () => {
    const source = profile("Priya Raman", "Senior Recruiter");
    expect(checkedPeople([listed("Priya Raman", "Senior Recruiter")], [source], question)).toEqual([{
      name: "Priya Raman", title: "Senior Recruiter", link: source.url, reason: "Works in recruiting or talent at Harborline",
      hiringManager: false, location: "", near: false, sourceUrl: source.url, sourceLabel: "LinkedIn, in search results",
    }]);
  });
  it("lists recruiters, then who the role reports to, then leaders in the area, the people team and other leaders", () => {
    const people: [string, string][] = [["Ann Lee", "Chief Financial Officer"], ["Bo Diaz", "Head of People"], ["Cy Moss", "Head of Design"], ["Di Park", "VP of Experience"], ["Ed Ruiz", "Recruiter"]];
    const found = checkedPeople(people.map(([n, t], i) => listed(n, t, String(i + 1))), people.map(([n, t]) => profile(n, t)), { ...question, reportsTo: ["VP of Experience"] });
    expect(names(found)).toEqual(["Ed Ruiz", "Di Park", "Cy Moss", "Bo Diaz", "Ann Lee"]);
    expect(found.filter((p) => p.hiringManager)).toHaveLength(1);
  });
  it.each([
    ["the source doesn't name them", listed("Made Up", "Recruiter"), profile("Priya Raman", "Recruiter")],
    ["the title isn't on the source", listed("Priya Raman", "Head of Design"), profile("Priya Raman", "Recruiter")],
    ["there is no such source", listed("Priya Raman", "Recruiter", "7"), profile("Priya Raman", "Recruiter")],
    ["they left", listed("Priya Raman", "Former Recruiter"), profile("Priya Raman", "Former Recruiter")],
    ["the profile never mentions the company", listed("Priya Raman", "Recruiter"), profile("Priya Raman", "Recruiter", { title: "Priya Raman - Recruiter - Fernwood | LinkedIn" })],
    ["only one name is given", listed("Priya", "Recruiter"), profile("Priya", "Recruiter")],
    ["they are neither a recruiter nor a leader", listed("Priya Raman", "Product Designer"), profile("Priya Raman", "Product Designer")],
  ])("leaves someone out when %s", (_why, person, source) => {
    expect(checkedPeople([person], [source], question)).toEqual([]);
  });
  it("won't join a name to a title from another part of a long page", () => {
    const page: Source = { url: "https://harborline.com/team", title: "Team", text: `Ann Lee, Recruiter\n${"Boats and more boats. ".repeat(30)}\nBo Diaz, Head of Design` };
    expect(names(checkedPeople([listed("Ann Lee", "Head of Design"), listed("Bo Diaz", "Head of Design")], [page], question))).toEqual(["Bo Diaz"]);
  });
  it("shows someone found twice once, keeping their profile", () => {
    const page: Source = { url: "https://www.harborline.com/team/", title: "Team", text: "BO DIAZ Head of Design" };
    const found = checkedPeople([listed("Bo Diaz", "Head of Design"), listed("Bo Diaz, MBA", "Head of Design", "2")], [page, profile("Bo Diaz", "Head of Design")], question);
    expect(found).toEqual([expect.objectContaining({ sourceLabel: "harborline.com/team", link: "https://www.linkedin.com/in/bo-diaz" })]);
  });
  describe("when someone is named on another person's profile", () => {
    const others = profile("Laura Finch", "Operations Manager", { text: "Laura works with MJ Oak Chen, VP of Design and Co-Founder at Harborline." });
    const mj = listed("MJ Oak Chen", "VP of Design and Co-Founder");
    it("never gives them that person's profile, and says whose it is", () => {
      expect(checkedPeople([mj], [others], question)).toEqual([expect.objectContaining({
        name: "MJ Oak Chen", link: "", sourceUrl: others.url, sourceLabel: "Named on Laura Finch's LinkedIn, in search results",
      })]);
    });
    it("uses their own profile when it is in the results too", () => {
      const own = profile("MJ Oak Chen", "VP of Design and Co-Founder");
      expect(checkedPeople([mj], [others, own], question)).toEqual([expect.objectContaining({ link: own.url, sourceUrl: own.url, sourceLabel: "LinkedIn, in search results" })]);
    });
    it("leaves them out when only the owner is tied to the company", () => {
      const viewed = profile("Laura Finch", "Recruiter", { text: "People also viewed: Bo Diaz, Head of Design at Fernwood" });
      expect(checkedPeople([listed("Bo Diaz", "Head of Design")], [viewed], question)).toEqual([]);
    });
  });
  it.each([
    ["a middle name", "MJ Chen", "MJ Oak Chen - Head of Design - Harborline | LinkedIn", "https://www.linkedin.com/in/x1"],
    ["qualifications", "Bo Diaz", "Bo Diaz, MBA - Head of Design - Harborline | LinkedIn", "https://www.linkedin.com/in/x1"],
    ["only the address", "Bo Diaz", "", "https://www.linkedin.com/in/bo-diaz-48120"],
  ])("knows a profile is theirs from %s", (_how, name, title, url) => {
    const source: Source = { url, title, text: `${name}, Head of Design at Harborline` };
    expect(checkedPeople([listed(name, "Head of Design")], [source], question)[0].link).toBe(url);
  });
  it("matches a source given as an address", () => {
    const page: Source = { url: "https://harborline.com/team", title: "", text: "Bo Diaz, Head of Design" };
    expect(checkedPeople([listed("Bo Diaz", "Head of Design", "https://www.harborline.com/team/")], [page], question)).toHaveLength(1);
  });
  it("keeps room for leaders when there are many recruiters, and stops at eight", () => {
    const titles = [...Array<string>(12).fill("Recruiter"), ...Array<string>(12).fill("Head of Design")];
    const people = titles.map((title, i) => [`Person ${String.fromCharCode(65 + i)}lee`, title] as const);
    const found = checkedPeople(people.map(([n, t], i) => listed(n, t, String(i + 1))), people.map(([n, t]) => profile(n, t)), question);
    expect(found.map((p) => p.title)).toEqual([...Array(4).fill("Recruiter"), ...Array(4).fill("Head of Design")]);
  });
  it.each([["Recruiter at Harborline", "Recruiter"], ["Head of Design @ Harborline", "Head of Design"], ["Talent Acquisition and…", "Talent Acquisition"], ["VP of Design", "VP of Design"]])("shows %j as %j", (title, shown) => {
    expect(checkedPeople([listed("Priya Raman", title)], [profile("Priya Raman", title)], question)[0].title).toBe(shown);
  });
  it("doesn't call training recruiting, and says a CPO may be over design", () => {
    const people = [["Ann Lee", "Director, Talent Development"], ["Bo Diaz", "Chief Product Officer"]] as const;
    const found = checkedPeople(people.map(([n, t], i) => listed(n, t, String(i + 1))), people.map(([n, t]) => profile(n, t)), question);
    expect(found.map((p) => p.reason)).toEqual(["May be over design at Harborline", "On the people team at Harborline"]);
  });
});

describe("checkedPeople near a place", () => {
  const near = { ...question, near: "Austin, TX" };
  const at = (location: string) => ({ text: `Experience: Harborline · Location: ${location} · 500+ connections` });

  it("gives a location only from the person's own profile", () => {
    const others = profile("Laura Finch", "Operations Manager", { text: "Works with Bo Diaz, Head of Design at Harborline · Location: Austin · 9 connections" });
    expect(checkedPeople([listed("Bo Diaz", "Head of Design")], [others], near)[0]).toMatchObject({ location: "", near: false });
    expect(checkedPeople([listed("Bo Diaz", "Head of Design")], [profile("Bo Diaz", "Head of Design", at("Austin, Texas"))], near)[0]).toMatchObject({ location: "Austin, Texas", near: true });
  });
  it("shows where people are when looking anywhere, with nobody nearby", () => {
    expect(checkedPeople([listed("Bo Diaz", "Head of Design")], [profile("Bo Diaz", "Head of Design", at("Denver"))], question)[0]).toMatchObject({ location: "Denver", near: false });
  });
  it("gives nearby people the places when there are too many, but keeps who the job reports to", () => {
    const people = [...Array.from({ length: 6 }, (_, i) => [`Far ${"ABCDEF"[i]}lee`, "Recruiter", "Denver"]), ...Array.from({ length: 3 }, (_, i) => [`Near ${"ABC"[i]}lee`, "Recruiter", "Austin"]), ["Di Park", "VP of Design", "Boston"]];
    const found = checkedPeople(people.map(([n, t], i) => listed(n, t, String(i + 1))), people.map(([n, t, place]) => profile(n, t, at(place))), { ...near, reportsTo: ["VP of Design"] });
    expect(names(found)).toEqual(["Near Alee", "Near Blee", "Near Clee", "Far Alee", "Di Park"]);
  });
});
