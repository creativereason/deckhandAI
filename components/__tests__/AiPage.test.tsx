import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import AiTabs from "@/components/ai-page/AiTabs";
import Overview from "@/components/ai-page/Overview";
import WhoDoesWhat from "@/components/ai-page/WhoDoesWhat";

let pathname = "/ai";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

type Reply = { status?: number; body: unknown };
const AGENT = { id: "1", name: "Muse", revokedAt: null };
const CONFIG = { ai_key_configured: true, ai_effective: { provider: "anthropic", model: "claude-sonnet-4-6" } };

function mockApi({ agents = { body: { agents: [] } }, config = { body: CONFIG }, agentApi = true }: { agents?: Reply; config?: Reply; agentApi?: boolean } = {}) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const reply: Reply = url === "/api/agents" ? agents : url === "/api/config" ? config : { body: { scraping: { canScrape: false }, agentApi } };
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 });
  }));
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); pathname = "/ai"; });

const currentTab = () => screen.getAllByRole("link").filter((l) => l.hasAttribute("aria-current")).map((l) => l.textContent);

describe("AI & bots tabs", () => {
  it("links to Overview, Bots, Usage and cost, and Setup", () => {
    render(<AiTabs />);
    expect(screen.getAllByRole("link").map((l) => [l.textContent, l.getAttribute("href")])).toEqual([["Overview", "/ai"], ["Bots", "/ai/bots"], ["Usage and cost", "/ai/usage"], ["Setup", "/ai/setup"]]);
  });

  it.each([["/ai", "Overview"], ["/ai/bots", "Bots"], ["/ai/usage", "Usage and cost"], ["/ai/setup", "Setup"], ["/ai/who-does-what", "Bots"]])("marks the tab for %s", (path, label) => {
    pathname = path;
    render(<AiTabs />);
    expect(currentTab()).toEqual([label]);
  });
});

describe("AI & bots overview", () => {
  // Z
  it("says it is loading before anything arrives", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    render(<Overview />);
    expect(screen.getAllByText("Loading…")).toHaveLength(2);
  });

  it("says there are no bots yet and no key yet", async () => {
    mockApi({ config: { body: { ai_key_configured: false, ai_effective: { provider: "anthropic" } } } });
    render(<Overview />);
    expect(await screen.findByText("No bots yet")).toBeInTheDocument();
    expect(await screen.findByText("No key yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add a bot" })).toHaveAttribute("href", "/ai/bots");
    expect(screen.getByRole("link", { name: "Add a key" })).toHaveAttribute("href", "/ai/setup");
  });

  // M
  it("says how many bots are working and quiet, and names the active bots", async () => {
    const DAY = 24 * 60 * 60 * 1000;
    mockApi({ agents: { body: { agents: [
      { ...AGENT, lastUsedAt: new Date().toISOString() },
      { ...AGENT, id: "2", name: "Duet", lastUsedAt: new Date(Date.now() - 4 * DAY).toISOString() },
      { ...AGENT, id: "3", name: "Old", revokedAt: "2026-12-01", lastUsedAt: new Date().toISOString() },
    ] } } });
    render(<Overview />);
    expect(await screen.findByText("1 working, 1 quiet")).toBeInTheDocument();
    expect(screen.getByText("Muse, Duet")).toBeInTheDocument();
    expect(await screen.findByText("Claude Sonnet 4.6")).toBeInTheDocument();
  });

  it("says bots that have never checked in are not used yet", async () => {
    mockApi({ agents: { body: { agents: [AGENT, { ...AGENT, id: "2", name: "Duet" }] } } });
    render(<Overview />);
    expect(await screen.findByText("2 not used yet")).toBeInTheDocument();
  });

  it("shows the five steps and links to who does what", () => {
    mockApi();
    render(<Overview />);
    for (const step of ["Find", "Check", "Score", "Decide", "Apply"]) expect(screen.getByRole("heading", { name: step })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See who does what" })).toHaveAttribute("href", "/ai/who-does-what");
  });

  // E
  it("says bots aren't available on installs without Supabase", async () => {
    mockApi({ agentApi: false, agents: { status: 409, body: { error: "Bots need Supabase, and this install keeps its data in GitHub. The deploy section of the README has the steps to switch." } } });
    render(<Overview />);
    expect(await screen.findByText("Not available here")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Add a bot" })).not.toBeInTheDocument();
  });

  it("says so when the bots or the key can't be loaded", async () => {
    mockApi({ agents: { status: 500, body: { error: "boom" } }, config: { status: 500, body: { error: "boom" } } });
    render(<Overview />);
    expect(await screen.findAllByText("Couldn't load")).toHaveLength(2);
  });
});

describe("Who does what", () => {
  it("claims no company brief and no shared work list", () => {
    render(<WhoDoesWhat />);
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.queryByText(/brief|work waiting/i)).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/needs you|—/i);
  });
});
