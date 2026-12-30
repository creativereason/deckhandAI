import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { SearchCard } from "@/components/find-jobs/SearchCard";
import type { AiFeatureChoices } from "@/lib/ai-features";
import type { JobSearchPlan } from "@/lib/job-search";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const PLAN: JobSearchPlan = {
  source: "anthropic", provider: "anthropic", needsKey: false, searchesPerQuery: 3,
  passes: [{ query: '"VP Design" job opening remote', scrapeGroup: "remote" }], titles: ["VP Design"],
};
const SCORING_LINE = /scored when you open the inbox/;

function renderWith(ai_features?: AiFeatureChoices) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(url === "/api/config" ? { ai_features } : {}), { status: 200 })));
  render(<SearchCard plan={PLAN} failed={false} />);
  // Lets the config read resolve before the cost note is checked.
  return act(() => new Promise((resolve) => setTimeout(resolve, 0)));
}

describe("What this costs: scoring line", () => {
  // O — one: scoring runs by itself, so the line stays
  it("says new jobs are scored when you open the inbox when Deckhand scores by itself", async () => {
    await renderWith({ score: "deckhand" });
    expect(screen.getByText(SCORING_LINE)).toBeInTheDocument();
  });

  // E — exception: scoring waits for a press, so the line is left out
  it.each<[string, AiFeatureChoices]>([
    ["ask", { score: "ask" }],
    ["bots", { score: "bots" }],
    ["off", { score: "off" }],
  ])("leaves the scoring line out when score is %s", async (_, choices) => {
    await renderWith(choices);
    expect(screen.queryByText(SCORING_LINE)).not.toBeInTheDocument();
    expect(screen.getByText(/To skip these costs, use your own bot instead\./)).toBeInTheDocument();
  });
});
