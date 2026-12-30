import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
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
    render(<BotWorkWaiting activity={READY} />);
    expect(Array.from(screen.getByTestId("work-list-heading").children).map((c) => c.textContent)).toEqual(["Work", "Waiting", "Who does it"]);
  });

  // B — boundary: the heading row is hidden when space is tight and uses the grid when there is room
  it("hides the heading row when space is tight and lays it out on the list's grid when there is room", () => {
    render(<BotWorkWaiting activity={READY} />);
    const heading = screen.getByTestId("work-list-heading");
    expect(heading.className).toContain("hidden");
    expect(heading.className).toContain("@lg:grid");
    expect(heading.className).toContain("@lg:grid-cols-");
  });

  // B — boundary: each row keeps its labels for screen readers when there is room
  it("keeps the Waiting and Who does it labels for screen readers when there is room, not hidden", () => {
    render(<BotWorkWaiting activity={READY} />);
    const row = within(screen.getByTestId("work-list-heading").parentElement?.querySelector("li") as HTMLElement);
    for (const label of ["Waiting", "Who does it"]) {
      const el = row.getByText(label);
      expect(el.className).toContain("@lg:sr-only");
      expect(el.className).not.toContain("@lg:hidden");
    }
  });
});
