import { describe, expect, it } from "vitest";
import { coveredBy, splitNew } from "@/lib/already-covered";

const RULES = [
  "Never open with a question \u2014 state the point instead.", "No sports metaphors in cover letters.",
  "Keep paragraphs short. Plain verbs. Numbers before adjectives.", "Close with a next step. Second person for instructions.",
];
const wording = (item: string, saved = RULES) => coveredBy("wording", item, saved);
const title = (item: string, saved: string[]) => coveredBy("title", item, saved);

describe("coveredBy", () => {
  // Z
  it("finds nothing when nothing is saved", () => expect(wording("No jargon", [])).toBeUndefined());
  // M
  it.each([
    ["Never open with a question; state the point instead", 0], ["No metaphors from sports", 1],
    ["Keep paragraphs short and use plain verbs", 2], ["Close with a next step and numbers", 3], ["Second person for instructions", 3],
  ])("knows %s is a rewording", (item, at) => expect(wording(item)).toBe(RULES[at]));
  // B
  it("lets a new rule through", () => expect(wording("Write like a neighbor giving directions, not a lawyer")).toBeUndefined());
  it("doesn't confuse a rule with its opposite", () => expect(wording("Use contractions often", ["Never use contractions often"])).toBeUndefined());
  it("doesn't confuse short names that share a word", () => {
    expect(wording("React", ["React Native"])).toBeUndefined();
    expect(wording("C++", ["C#"])).toBeUndefined();
    expect(wording("Data Models", ["Data Entry"])).toBeUndefined();
  });
  it("needs every word of a title to match", () => {
    expect(title("Manager, Data", ["Manager Data Platform"])).toBe("Manager Data Platform");
    expect(title("Senior Manager / Manager, Field Operations", ["Senior Manager Field Operations"])).toBe("Senior Manager Field Operations");
    expect(title("Senior Manager, Data", ["Manager Data Platform"])).toBeUndefined();
    expect(title("Manager, Data Quality", ["Manager Data Platform"])).toBeUndefined();
  });
  // I
  it("matches companies by their tidied name", () => expect(coveredBy("company", "Acme", ["Acme Inc."])).toBe("Acme Inc."));
});

describe("splitNew", () => {
  it("compares new items with each other as well", () => {
    expect(splitNew("wording", ["Active voice always", "Always active voice"], []))
      .toEqual({ added: ["Active voice always"], covered: [{ item: "Always active voice", by: "Active voice always" }] });
  });
});
