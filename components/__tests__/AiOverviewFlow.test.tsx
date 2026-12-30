import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import Overview from "@/components/ai-page/Overview";
import type { AiFeatureChoices } from "@/lib/ai-features";

vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function mockConfig(ai_features?: AiFeatureChoices) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    // Other reads fail, so the cards beside the flow show their own "unavailable" state.
    if (url !== "/api/config") return new Response("{}", { status: 500 });
    return new Response(JSON.stringify({ ai_features }), { status: 200 });
  }));
}

/** Lets the one config read resolve and re-render. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

async function renderWith(ai_features?: AiFeatureChoices) {
  mockConfig(ai_features);
  render(<Overview />);
  await settle();
}

const step = (title: string) => screen.getAllByRole("listitem").find((li) => li.textContent?.startsWith(title)) as HTMLElement;
const findWho = () => within(step("Find"));
const scoreWho = () => within(step("Score"));

describe("How a job moves: Find badges", () => {
  // Z — zero: while the choices load, Find shows what "deckhand" shows
  it("shows Deckhand's AI and Your bots while the choices load", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    render(<Overview />);
    expect(findWho().getByText("Deckhand's AI")).toBeInTheDocument();
    expect(findWho().getByText("Your bots")).toBeInTheDocument();
  });

  // O — one: deckhand shows both, since bots can always add jobs
  it("shows both badges when Deckhand does the search", async () => {
    await renderWith({ "find-jobs": "deckhand" });
    expect(findWho().getByText("Deckhand's AI")).toBeInTheDocument();
    expect(findWho().getByText("Your bots")).toBeInTheDocument();
  });

  // M — many: bots shows only Your bots
  it("shows only Your bots when the bots do the search", async () => {
    await renderWith({ "find-jobs": "bots" });
    expect(findWho().getByText("Your bots")).toBeInTheDocument();
    expect(findWho().queryByText("Deckhand's AI")).not.toBeInTheDocument();
  });

  // E — exception: off still leaves the bots, so only Your bots shows
  it("shows only Your bots when Deckhand's AI is off for search", async () => {
    await renderWith({ "find-jobs": "off" });
    expect(findWho().getByText("Your bots")).toBeInTheDocument();
    expect(findWho().queryByText("Deckhand's AI")).not.toBeInTheDocument();
  });

  // B — boundary: the summary claim is true only when summaries run by themselves
  it("says it writes a summary only when summaries run by themselves", async () => {
    await renderWith({ "find-jobs": "deckhand", summary: "deckhand" });
    expect(step("Find")).toHaveTextContent("writes a summary");
  });

  it("drops the summary claim when summaries wait for a press", async () => {
    await renderWith({ "find-jobs": "deckhand", summary: "ask" });
    expect(step("Find")).not.toHaveTextContent("writes a summary");
    expect(step("Find")).toHaveTextContent("Searches Indeed and the web");
  });
});

describe("How a job moves: Score badges", () => {
  // O — one: deckhand shows Deckhand's AI
  it("shows Deckhand's AI when Deckhand scores by itself", async () => {
    await renderWith({ score: "deckhand" });
    expect(scoreWho().getByText("Deckhand's AI")).toBeInTheDocument();
  });

  // M — many: bots shows Your bots
  it("shows Your bots when the bots score", async () => {
    await renderWith({ score: "bots" });
    expect(scoreWho().getByText("Your bots")).toBeInTheDocument();
    expect(scoreWho().queryByText("Deckhand's AI")).not.toBeInTheDocument();
  });

  // E — exception: ask shows Deckhand's AI with a note about the press
  it("shows Deckhand's AI and says it rates the fit when you ask", async () => {
    await renderWith({ score: "ask" });
    expect(scoreWho().getByText("Deckhand's AI")).toBeInTheDocument();
    expect(scoreWho().getByText("Rates the fit when you ask")).toBeInTheDocument();
  });

  // E — exception: off shows an outline Off badge
  it("shows an outline Off badge when scoring is off", async () => {
    await renderWith({ score: "off" });
    expect(scoreWho().getByText("Off")).toBeInTheDocument();
    expect(scoreWho().queryByText("Deckhand's AI")).not.toBeInTheDocument();
  });
});
