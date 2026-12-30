import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { BotCard } from "@/components/find-jobs/BotCard";
import { botNamesLabel } from "@/components/find-jobs/BotNames";
import { BOT_INSTRUCTIONS } from "@/components/find-jobs/BotInstructions";

type Reply = { status: number; body: unknown } | "network" | "pending";
interface Routes { agents?: Reply; activity?: Reply }

const SETUP_TITLE = "Or use your own bot";
const BOTS_TITLE = (names: string) => `${names} can search for you`;

function reply(r: Reply | undefined, fallback: Reply): Promise<Response> {
  const chosen = r ?? fallback;
  if (chosen === "network") return Promise.reject(new TypeError("Failed to fetch"));
  if (chosen === "pending") return new Promise<Response>(() => {});
  return Promise.resolve(new Response(JSON.stringify(chosen.body), { status: chosen.status, headers: { "Content-Type": "application/json" } }));
}

function mockApi(routes: Routes) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url === "/api/agents") return reply(routes.agents, { status: 200, body: { agents: [] } });
    if (url === "/api/agents/activity") return reply(routes.activity, { status: 200, body: { available: false } });
    return reply(undefined, { status: 404, body: {} });
  }));
}

function agent(name: string, revokedAt: string | null = null) {
  return { id: `id-${name}`, name, keyPrefix: "dk_abc", scopes: [], createdAt: "2026-12-01T00:00:00.000Z", revokedAt, lastUsedAt: null };
}

function counts(added: number, refused: number, scored = 0) {
  return { added, kept: 0, scored, refused };
}

function activity(name: string, day: ReturnType<typeof counts>) {
  return { agentId: `id-${name}`, name, week: day, day };
}

const activeAgents = (...names: string[]) => ({ status: 200, body: { agents: names.map((n) => agent(n)) } });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window.navigator, "clipboard");
});

describe("botNamesLabel", () => {
  // Z — Zero
  it("returns an empty label for no names", () => {
    expect(botNamesLabel([])).toBe("");
  });

  // O — One
  it("returns the name alone for one bot", () => {
    expect(botNamesLabel(["Muse"])).toBe("Muse");
  });

  // M — Many
  it("joins two bots with and", () => {
    expect(botNamesLabel(["Muse", "Duet"])).toBe("Muse and Duet");
  });

  it("names the first two and counts the rest when there are three or more", () => {
    expect(botNamesLabel(["Muse", "Duet", "Grok"])).toBe("Muse, Duet and 1 more");
    expect(botNamesLabel(["Muse", "Duet", "Grok", "Claude"])).toBe("Muse, Duet and 2 more");
  });
});

describe("BotCard when there are no bots to show", () => {
  // Z — Zero
  it("shows today's setup steps when no bot is active", async () => {
    mockApi({ agents: { status: 200, body: { agents: [agent("Muse", "2026-12-20T00:00:00.000Z")] } } });
    render(<BotCard titles={[]} />);
    expect(await screen.findByText(SETUP_TITLE)).toBeInTheDocument();
    expect(screen.queryByText(/can search for you/)).not.toBeInTheDocument();
  });

  it("shows the setup steps when /api/agents answers 409", async () => {
    mockApi({ agents: { status: 409, body: { error: "database_outdated" } } });
    render(<BotCard titles={[]} />);
    expect(await screen.findByText(SETUP_TITLE)).toBeInTheDocument();
  });

  it("shows the setup steps when /api/agents can't be reached", async () => {
    mockApi({ agents: "network" });
    render(<BotCard titles={[]} />);
    expect(await screen.findByText(SETUP_TITLE)).toBeInTheDocument();
  });
});

describe("BotCard with active bots", () => {
  // O — One
  it("names a single active bot in the section title", async () => {
    mockApi({ agents: activeAgents("Muse") });
    render(<BotCard titles={[]} />);
    expect(await screen.findByText(BOTS_TITLE("Muse"))).toBeInTheDocument();
    expect(screen.queryByText(SETUP_TITLE)).not.toBeInTheDocument();
  });

  it("joins two active bots with and", async () => {
    mockApi({ agents: activeAgents("Muse", "Duet") });
    render(<BotCard titles={[]} />);
    expect(await screen.findByText(BOTS_TITLE("Muse and Duet"))).toBeInTheDocument();
  });

  // M — Many
  it("counts the bots past the first two", async () => {
    mockApi({ agents: activeAgents("Muse", "Duet", "Grok") });
    render(<BotCard titles={[]} />);
    expect(await screen.findByText(BOTS_TITLE("Muse, Duet and 1 more"))).toBeInTheDocument();
  });

  // B — Boundary: a revoked bot is not one that searches for you
  it("leaves revoked bots out of the names", async () => {
    mockApi({ agents: { status: 200, body: { agents: [agent("Muse"), agent("Grok", "2026-12-20T00:00:00.000Z")] } } });
    render(<BotCard titles={[]} />);
    expect(await screen.findByText(BOTS_TITLE("Muse"))).toBeInTheDocument();
    expect(screen.queryByText(/Grok/)).not.toBeInTheDocument();
  });

  // I — Interface
  it("links to Add a bot, Manage your bots and See who does what", async () => {
    mockApi({ agents: activeAgents("Muse") });
    render(<BotCard titles={[]} />);
    expect(await screen.findByRole("link", { name: "Add a bot" })).toHaveAttribute("href", "/ai/bots");
    expect(screen.getByRole("link", { name: "Manage your bots" })).toHaveAttribute("href", "/ai/bots");
    expect(screen.getByRole("link", { name: "See who does what" })).toHaveAttribute("href", "/ai/who-does-what");
  });
});

describe("BotCard's last-day numbers", () => {
  // M — Many: totals are summed over every bot's day, not its week
  it("adds up found, repeats removed, added and scored across bots", async () => {
    mockApi({
      agents: activeAgents("Muse", "Duet"),
      activity: { status: 200, body: { available: true, work: [], bots: [activity("Muse", counts(4, 5, 3)), activity("Duet", counts(2, 3, 2))] } },
    });
    render(<BotCard titles={[]} />);
    expect(await screen.findByText("In the last day")).toBeInTheDocument();
    expect(screen.getByText("found").closest("li")).toHaveTextContent("14");
    expect(screen.getByText("repeats removed").closest("li")).toHaveTextContent("8");
    expect(screen.getByText("added to your Inbox").closest("li")).toHaveTextContent("6");
    expect(screen.getByText("scored").closest("li")).toHaveTextContent("5");
  });

  it("writes one row per bot with what it found and added", async () => {
    mockApi({
      agents: activeAgents("Muse"),
      activity: { status: 200, body: { available: true, work: [], bots: [activity("Muse", counts(4, 5))] } },
    });
    render(<BotCard titles={[]} />);
    expect(await screen.findByText("9 found, 4 added")).toBeInTheDocument();
  });

  // Z — Zero: a known zero is shown as nothing happened, not as a missing number
  it("says nothing happened for a bot with no activity in the last day", async () => {
    mockApi({
      agents: activeAgents("Muse"),
      activity: { status: 200, body: { available: true, work: [], bots: [activity("Muse", counts(0, 0))] } },
    });
    render(<BotCard titles={[]} />);
    expect(await screen.findByText("Nothing in the last day")).toBeInTheDocument();
    expect(screen.getByText("found").closest("li")).toHaveTextContent("0");
  });
});

describe("BotCard when activity is unknown", () => {
  // Z — Zero: never show a 0 for something we don't know
  it("shows the bot section without numbers while activity loads", async () => {
    mockApi({ agents: activeAgents("Muse"), activity: "pending" });
    render(<BotCard titles={[]} />);
    expect(await screen.findByText(BOTS_TITLE("Muse"))).toBeInTheDocument();
    expect(screen.queryByText("In the last day")).not.toBeInTheDocument();
    expect(screen.queryByText("found")).not.toBeInTheDocument();
    expect(screen.getByText("Copy instructions")).toBeInTheDocument();
  });

  it("shows the bot section without numbers when activity fails", async () => {
    mockApi({ agents: activeAgents("Muse"), activity: { status: 500, body: {} } });
    render(<BotCard titles={[]} />);
    expect(await screen.findByText(BOTS_TITLE("Muse"))).toBeInTheDocument();
    expect(screen.queryByText("In the last day")).not.toBeInTheDocument();
    expect(screen.queryByText(/found, /)).not.toBeInTheDocument();
  });

  it("shows the bot section without numbers when activity is not available", async () => {
    mockApi({ agents: activeAgents("Muse"), activity: { status: 200, body: { available: false } } });
    render(<BotCard titles={[]} />);
    expect(await screen.findByText(BOTS_TITLE("Muse"))).toBeInTheDocument();
    expect(screen.queryByText("In the last day")).not.toBeInTheDocument();
    expect(screen.queryByText("Nothing in the last day")).not.toBeInTheDocument();
  });
});

describe("the copyable instructions", () => {
  // I — Interface: the wording a bot reads
  it("names the real MCP tools and the weekday repeat", async () => {
    mockApi({ agents: activeAgents("Muse") });
    render(<BotCard titles={[]} />);
    expect(await screen.findByText("Paste this into each bot and ask it to repeat every weekday morning")).toBeInTheDocument();
    for (const tool of ["get_targets", "check_duplicates", "add_pending_job"]) {
      expect(BOT_INSTRUCTIONS).toContain(tool);
    }
  });

  // E — Exception: the copy succeeds
  it("copies the instructions and confirms it", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(window.navigator, "clipboard", { value: { writeText }, configurable: true });
    mockApi({ agents: activeAgents("Muse") });
    render(<BotCard titles={[]} />);
    fireEvent.click(await screen.findByRole("button", { name: "Copy instructions" }));
    expect(await screen.findByText("Copied. Paste it into each bot.")).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(BOT_INSTRUCTIONS);
  });

  // E — Exception: the copy fails
  it("reports when copying fails", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    Object.defineProperty(window.navigator, "clipboard", { value: { writeText }, configurable: true });
    mockApi({ agents: activeAgents("Muse") });
    render(<BotCard titles={[]} />);
    fireEvent.click(await screen.findByRole("button", { name: "Copy instructions" }));
    await waitFor(() => expect(screen.getByText(/Couldn't copy/)).toBeInTheDocument());
  });
});
