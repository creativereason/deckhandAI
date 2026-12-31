import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import BotWorkWaiting from "@/components/ai-page/BotWorkWaiting";
import type { ActivityView } from "@/components/ai-page/bot-activity-view";

afterEach(cleanup);

const READY: ActivityView = {
  state: "ready",
  bots: [],
  work: [{ kind: "score", waiting: 2, worker: "deckhand", bots: [] }],
};

describe("BotWorkWaiting column headings", () => {
  // O — one: the heading row names the three columns, in order
  it("shows one heading row with Work, Waiting and Who does it in order", () => {
    render(<BotWorkWaiting activity={READY} onWorkDone={() => {}} />);
    expect(Array.from(screen.getByTestId("work-list-heading").children).map((c) => c.textContent)).toEqual(["Work", "Waiting", "Who does it"]);
  });

  // B — boundary: the heading row is hidden when space is tight and uses the grid when there is room
  it("hides the heading row when space is tight and lays it out on the list's grid when there is room", () => {
    render(<BotWorkWaiting activity={READY} onWorkDone={() => {}} />);
    const heading = screen.getByTestId("work-list-heading");
    expect(heading.className).toContain("hidden");
    expect(heading.className).toContain("@lg:grid");
    expect(heading.className).toContain("@lg:grid-cols-");
  });

  // B — boundary: each row keeps its labels for screen readers when there is room
  it("keeps the Waiting and Who does it labels for screen readers when there is room, not hidden", () => {
    render(<BotWorkWaiting activity={READY} onWorkDone={() => {}} />);
    const row = within(screen.getByTestId("work-list-heading").parentElement?.querySelector("li") as HTMLElement);
    for (const label of ["Waiting", "Who does it"]) {
      const el = row.getByText(label);
      expect(el.className).toContain("@lg:sr-only");
      expect(el.className).not.toContain("@lg:hidden");
    }
  });
});

const work = (kind: "summary" | "score", waiting: number, worker: "off" | "deckhand" | "ask" | "bots"): ActivityView => ({
  state: "ready",
  bots: [],
  work: [{ kind, waiting, worker, bots: [] }],
});

describe("BotWorkWaiting summarize button", () => {
  // Z — Zero: nothing waiting, nothing to summarize
  it("hides the summarize button when no jobs are waiting", () => {
    render(<BotWorkWaiting activity={work("summary", 0, "deckhand")} onWorkDone={() => {}} />);
    expect(screen.queryByRole("button", { name: /Summarize/ })).toBeNull();
  });

  // B — Boundary: summaries are switched off
  it("hides the summarize button when summaries are off", () => {
    render(<BotWorkWaiting activity={work("summary", 2, "off")} onWorkDone={() => {}} />);
    expect(screen.queryByRole("button", { name: /Summarize/ })).toBeNull();
  });

  // O — One: shown on the summary row with a count
  it.each(["deckhand", "ask", "bots"] as const)("shows the summarize button when worker is %s", (worker) => {
    render(<BotWorkWaiting activity={work("summary", 2, worker)} onWorkDone={() => {}} />);
    expect(screen.getByRole("button", { name: "Summarize 2 jobs" })).toBeInTheDocument();
  });

  // B — Boundary: the score row never gets this button
  it("does not show the summarize button on the score row", () => {
    render(<BotWorkWaiting activity={work("score", 2, "deckhand")} onWorkDone={() => {}} />);
    expect(screen.queryByRole("button", { name: /Summarize/ })).toBeNull();
  });

  // O — One: the list is refreshed after the button runs
  it("calls onWorkDone after the summaries run", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response(JSON.stringify({ summarized: 2, failed: 0, unreadable: 0 })))));
    const onWorkDone = vi.fn();
    render(<BotWorkWaiting activity={work("summary", 2, "deckhand")} onWorkDone={onWorkDone} />);

    fireEvent.click(screen.getByRole("button", { name: "Summarize 2 jobs" }));

    await waitFor(() => expect(onWorkDone).toHaveBeenCalledTimes(1));
    vi.unstubAllGlobals();
  });
});
