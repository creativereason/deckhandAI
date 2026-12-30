import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import BotTeamList from "@/components/ai-page/BotTeamList";
import type { AgentRecord } from "@/lib/agents";

afterEach(cleanup);

const BOT: AgentRecord = {
  id: "1", name: "Muse", keyPrefix: "dk_abc", scopes: [], createdAt: "2026-12-01T00:00:00Z",
  revokedAt: null, lastUsedAt: new Date().toISOString(),
};
const READY = { state: "ready" as const, bots: [], work: [] };

function renderList() {
  render(<BotTeamList agents={[BOT]} activity={READY} onOpen={() => {}} />);
}

const headingRow = () => screen.getByTestId("bot-list-heading");
const rowButton = () => screen.getByRole("button", { name: "Open Muse" });

describe("BotTeamList column headings", () => {
  // O — one: the heading row names the four columns, in the order of the grid
  it("shows one heading row with Bot, Last check-in, This week and Status in order", () => {
    renderList();
    expect(Array.from(headingRow().children).map((c) => c.textContent)).toEqual(["Bot", "Last check-in", "This week", "Status"]);
  });

  // B — boundary: the heading row is hidden when space is tight and uses the grid when there is room
  it("hides the heading row when space is tight and lays it out on the list's grid when there is room", () => {
    renderList();
    expect(headingRow().className).toContain("hidden");
    expect(headingRow().className).toContain("@3xl:grid");
    expect(headingRow().className).toContain("@3xl:grid-cols-");
  });

  // B — boundary: each row keeps its labels for screen readers at every width
  it("keeps each row's labels for screen readers when there is room, not hidden", () => {
    renderList();
    const row = within(rowButton());
    for (const label of ["Last check-in", "This week"]) {
      const el = row.getByText(label);
      expect(el.className).toContain("@3xl:sr-only");
      expect(el.className).not.toContain("@3xl:hidden");
    }
  });

  // E — exception: the status cell has no visible label, so its name is read only by screen readers
  it("gives each row's status cell a screen-reader label that is never shown", () => {
    renderList();
    expect(within(rowButton()).getByText("Status").className).toContain("sr-only");
  });

  // M — many: a removed bot shouldn't sit above the ones still working
  it("lists revoked bots last, with Revoked as their status", () => {
    const old = { ...BOT, id: "2", name: "Old", revokedAt: "2026-12-02T00:00:00Z" };
    render(<BotTeamList agents={[old, BOT]} activity={READY} onOpen={() => {}} />);
    expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Open Muse", "Open Old"]);
    expect(within(screen.getByRole("button", { name: "Open Old" })).getByText("Revoked")).toBeInTheDocument();
  });

  // I — interface: a row has to look like it opens something
  it("shows an arrow on each row that screen readers skip", () => {
    renderList();
    expect(rowButton().querySelector("svg.lucide-chevron-right")).toHaveAttribute("aria-hidden", "true");
  });
});
