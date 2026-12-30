import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import AgentsSettings from "@/components/AgentsSettings";
import type { AgentRecord } from "@/lib/agents";
import type { BotActivityReply } from "@/components/ai-page/bot-activity-types";

const DAY = 24 * 60 * 60 * 1000;
const NOW_ISO = () => new Date().toISOString();
const FOUR_DAYS_AGO = () => new Date(Date.now() - 4 * DAY).toISOString();

function agent(overrides: Partial<AgentRecord> & { id: string; name: string }): AgentRecord {
  return { keyPrefix: "dk_AbCd1234", scopes: ["jobs:read", "jobs:add_pending"], createdAt: "2026-11-14T12:00:00.000Z", revokedAt: null, lastUsedAt: null, ...overrides };
}

const NONE = { added: 0, kept: 0, scored: 0, refused: 0 };
const MUSE = agent({ id: "a-muse", name: "Muse", lastUsedAt: NOW_ISO() });
const DUET = agent({ id: "a-duet", name: "Duet", lastUsedAt: NOW_ISO() });
const GROK = agent({ id: "a-grok", name: "Grok", lastUsedAt: FOUR_DAYS_AGO() });

const ACTIVITY: BotActivityReply = {
  available: true,
  bots: [
    { agentId: "a-muse", name: "Muse", week: { added: 9, kept: 4, scored: 2, refused: 0 }, day: NONE },
    { agentId: "a-duet", name: "Duet", week: { added: 6, kept: 3, scored: 1, refused: 2 }, day: NONE },
    { agentId: "a-grok", name: "Grok", week: { added: 2, kept: 1, scored: 0, refused: 0 }, day: NONE },
  ],
  work: [
    { kind: "summary", waiting: 0, worker: "bots", bots: ["Muse", "Duet"] },
    { kind: "score", waiting: 4, worker: "deckhand", bots: [] },
  ],
};

type Reply = { status: number; body: unknown } | "pending" | "throw";

/** Answers the bot list and the activity call; any other request fails the test. */
function mockFetch({ agents, activity }: { agents: AgentRecord[]; activity: Reply }) {
  const fetchMock = vi.fn(async (url: string) => {
    if (url === "/api/agents") return new Response(JSON.stringify({ agents }), { status: 200 });
    if (url === "/api/agents/activity") {
      if (activity === "pending") return new Promise<Response>(() => {});
      if (activity === "throw") throw new Error("network down");
      return new Response(JSON.stringify(activity.body), { status: activity.status });
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const ok = (body: BotActivityReply): Reply => ({ status: 200, body });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Your bots", () => {
  describe("when activity is available", () => {
    it("shows each active bot with its check-in and this week's numbers", async () => {
      mockFetch({ agents: [MUSE, DUET], activity: ok(ACTIVITY) });
      render(<AgentsSettings />);

      const muse = await screen.findByRole("button", { name: "Open Muse" });
      expect(within(muse).getByText("9 added, 4 kept")).toBeInTheDocument();
      expect(within(muse).getByText(/^Today, /)).toBeInTheDocument();
      expect(within(screen.getByRole("button", { name: "Open Duet" })).getByText("6 added, 3 kept, 2 repeats removed")).toBeInTheDocument();
    });

    it("shows repeats removed only for a bot that had some", async () => {
      mockFetch({ agents: [MUSE, DUET], activity: ok(ACTIVITY) });
      render(<AgentsSettings />);

      expect(await screen.findByText("6 added, 3 kept, 2 repeats removed")).toBeInTheDocument();
      expect(screen.queryByText(/^9 added, 4 kept, /)).not.toBeInTheDocument();
    });

    it("badges each bot Working, Quiet or Not used yet, with an icon and the word", async () => {
      mockFetch({ agents: [MUSE, GROK, agent({ id: "a-new", name: "Claude Code" })], activity: ok({ ...ACTIVITY, bots: [] }) });
      render(<AgentsSettings />);

      expect(await screen.findByText("Working")).toBeInTheDocument();
      expect(screen.getByText("Quiet")).toBeInTheDocument();
      expect(screen.getByText("Not used yet")).toBeInTheDocument();
    });

    it("gives the last check-in of a quiet bot as days ago", async () => {
      mockFetch({ agents: [GROK], activity: ok(ACTIVITY) });
      render(<AgentsSettings />);

      expect(await screen.findByText("4 days ago")).toBeInTheDocument();
    });

    it("says a quiet bot may have used up its free usage, and that others can take its work when one is working", async () => {
      mockFetch({ agents: [MUSE, GROK], activity: ok(ACTIVITY) });
      render(<AgentsSettings />);

      expect(await screen.findByText(/Grok hasn't checked in for 4 days\. It may have used up its free usage for now\. Your other bots can still take its work\./)).toBeInTheDocument();
    });

    it("leaves out the other-bots sentence when no other bot is working", async () => {
      mockFetch({ agents: [GROK], activity: ok(ACTIVITY) });
      render(<AgentsSettings />);

      expect(await screen.findByText("Grok hasn't checked in for 4 days. It may have used up its free usage for now.")).toBeInTheDocument();
      expect(screen.queryByText(/other bots can still take its work/)).not.toBeInTheDocument();
    });

    it("shows no quiet sentence for a bot that has never checked in", async () => {
      mockFetch({ agents: [agent({ id: "a-new", name: "Claude Code" })], activity: ok({ ...ACTIVITY, bots: [] }) });
      render(<AgentsSettings />);

      expect(await screen.findByText("Not used yet")).toBeInTheDocument();
      expect(screen.queryByText(/hasn't checked in/)).not.toBeInTheDocument();
    });
  });

  describe("when a bot was removed", () => {
    it("still lists it with a Revoked badge and without numbers", async () => {
      mockFetch({ agents: [MUSE, agent({ id: "a-old", name: "Old", revokedAt: "2026-12-01T00:00:00.000Z" })], activity: ok(ACTIVITY) });
      render(<AgentsSettings />);

      expect(await screen.findByText("Revoked")).toBeInTheDocument();
      expect(screen.getByText("Old")).toBeInTheDocument();
      expect(screen.queryByText("Quiet")).not.toBeInTheDocument();
    });
  });

  describe("Work waiting", () => {
    it("explains that each job goes to one bot at a time", async () => {
      mockFetch({ agents: [MUSE], activity: ok(ACTIVITY) });
      render(<AgentsSettings />);

      expect(await screen.findByText("Deckhand gives each job to one bot at a time, so two never do the same work.")).toBeInTheDocument();
    });

    it("shows each kind of work with how many wait and who does it", async () => {
      mockFetch({ agents: [MUSE], activity: ok(ACTIVITY) });
      render(<AgentsSettings />);

      const summary = (await screen.findByText("Summarize new jobs")).closest("li") as HTMLElement;
      expect(within(summary).getByText("None")).toBeInTheDocument();
      expect(within(summary).getByText("Muse, Duet")).toBeInTheDocument();
      const score = screen.getByText("Score new jobs").closest("li") as HTMLElement;
      expect(within(score).getByText("4 jobs")).toBeInTheDocument();
      expect(within(score).getByText("Deckhand's AI")).toBeInTheDocument();
    });

    it("says no bot is allowed yet when the bot list is empty", async () => {
      mockFetch({ agents: [MUSE], activity: ok({ ...ACTIVITY, work: [{ kind: "summary", waiting: 2, worker: "bots", bots: [] }] }) });
      render(<AgentsSettings />);

      expect(await screen.findByText("No bot is allowed to do this yet")).toBeInTheDocument();
    });

    it("says Only when you ask and Off for those choices", async () => {
      mockFetch({ agents: [MUSE], activity: ok({ ...ACTIVITY, work: [
        { kind: "summary", waiting: 0, worker: "ask", bots: [] },
        { kind: "score", waiting: 0, worker: "off", bots: [] },
      ] }) });
      render(<AgentsSettings />);

      expect(await screen.findByText("Only when you ask")).toBeInTheDocument();
      expect(screen.getByText("Off")).toBeInTheDocument();
    });

    it("links to Change who does what on the usage page, and has no select", async () => {
      mockFetch({ agents: [MUSE], activity: ok(ACTIVITY) });
      render(<AgentsSettings />);

      expect(await screen.findByRole("link", { name: "Change who does what" })).toHaveAttribute("href", "/ai/usage");
      expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    });
  });

  describe("when activity cannot be loaded", () => {
    it.each([
      ["the request fails", { status: 500, body: { error: "boom" } } as Reply],
      ["the request throws", "throw" as Reply],
      ["the tables are not there yet", ok({ available: false })],
    ])("keeps the bot list working without numbers when %s", async (_label, activity) => {
      mockFetch({ agents: [MUSE, GROK], activity });
      render(<AgentsSettings />);

      expect(await screen.findByRole("button", { name: "Open Muse" })).toBeInTheDocument();
      expect(screen.getByText("Working")).toBeInTheDocument();
      expect(screen.getByText("Quiet")).toBeInTheDocument();
      expect(screen.queryByText(/added,/)).not.toBeInTheDocument();
      expect(screen.queryByText("0 added, 0 kept")).not.toBeInTheDocument();
      expect(screen.queryByText("Summarize new jobs")).not.toBeInTheDocument();
      expect(screen.queryByText("None")).not.toBeInTheDocument();
    });

    it("says Work waiting is not available, and never shows a count", async () => {
      mockFetch({ agents: [MUSE], activity: { status: 500, body: {} } });
      render(<AgentsSettings />);

      expect(await screen.findByText("Work waiting isn't available right now.")).toBeInTheDocument();
      expect(screen.queryByText("Deckhand gives each job to one bot at a time, so two never do the same work.")).not.toBeInTheDocument();
    });

    it("shows the numbers as not available while activity is still loading", async () => {
      mockFetch({ agents: [MUSE], activity: "pending" });
      render(<AgentsSettings />);

      expect(await screen.findByRole("button", { name: "Open Muse" })).toBeInTheDocument();
      expect(screen.queryByText(/added,/)).not.toBeInTheDocument();
      expect(screen.getByText("Loading work waiting…")).toBeInTheDocument();
    });
  });
});
