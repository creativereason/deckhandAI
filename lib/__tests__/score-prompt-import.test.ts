import { describe, expect, it } from "vitest";
import { buildScorePrompt } from "@/lib/prompts";

const job = { company: "Acme", role: "PM" };

describe("buildScorePrompt deal-breakers", () => {
  it("says nothing about them when there are none", () => {
    expect(buildScorePrompt(job, {}).user).not.toMatch(/Deal-breakers|Companies to avoid/);
  });

  it("lists them when the person has some", () => {
    const { user } = buildScorePrompt(job, { preferences: { deal_breakers: ["Ad tech"], avoid_companies: ["Gambleco"] } });
    expect(user).toContain("Deal-breakers: Ad tech\nCompanies to avoid: Gambleco");
  });
});
