import { describe, expect, it } from "vitest";
import { isUnscored } from "@/lib/score-state";

describe("isUnscored", () => {
  it("returns true when a job has neither a fit nor a reason", () => {
    expect(isUnscored({ fit: "", scoreRationale: "" })).toBe(true);
  });
  it.each([{ fit: "good" }, { scoreRationale: "Matches your titles" }])("returns false for %o", (job) => {
    expect(isUnscored(job)).toBe(false);
  });
});
