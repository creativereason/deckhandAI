import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import FindJobs from "@/components/find-jobs/FindJobs";
import { botPrompt, claudeCodeCommand } from "@/components/find-jobs/BotCard";
import { addStep, EMPTY_SUMMARY } from "@/components/find-jobs/use-job-search";
import type { JobSearchPlan, JobSearchStep } from "@/lib/job-search";

type Reply = { status: number; body: unknown };

const PASSES = [
  { query: '"VP Design" job opening remote', scrapeGroup: "remote" as const },
  { query: '"VP Design" job opening "Chicago, IL"', scrapeGroup: "local" as const },
];
const ANTHROPIC: JobSearchPlan = { source: "anthropic", provider: "anthropic", needsKey: false, searchesPerQuery: 3, passes: PASSES, titles: ["VP Design"] };
const CAPS = { scraping: { canScrape: false }, braveSearch: false, agentApi: true };

function step(index: number, extra: Partial<JobSearchStep> = {}): JobSearchStep {
  const next = index + 1 < PASSES.length ? index + 1 : null;
  return { query: PASSES[index].query, index, total: PASSES.length, next, found: 2, added: 1, searches: 3, tokens: 9000, ...extra };
}

function mockApi(plan: Reply, steps: Reply[] = [], caps: unknown = CAPS) {
  const queue = [...steps];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const reply: Reply | undefined = url === "/api/capabilities" ? { status: 200, body: caps }
      : method === "GET" ? plan : queue.shift();
    if (!reply) throw new Error(`Unexpected request: ${method} ${url}`);
    return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const postedIndexes = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.filter(([, init]) => init?.method === "POST").map(([, init]) => JSON.parse(String(init?.body)).index);

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("addStep", () => {
  // Z — Zero
  it("leaves the totals as they are for an empty step", () => {
    expect(addStep(EMPTY_SUMMARY, step(0, { found: 0, added: 0, searches: 0, tokens: undefined }))).toEqual(EMPTY_SUMMARY);
  });

  // M — Many
  it("adds up the totals and lists a repeated error once", () => {
    const once = addStep(EMPTY_SUMMARY, step(0, { error: "Rate limited" }));
    const twice = addStep(once, step(1, { error: "Rate limited" }));
    expect(twice).toEqual({ added: 2, found: 4, searches: 6, tokens: 18000, errors: ["Rate limited"] });
  });
});

describe("botPrompt", () => {
  // Z — Zero
  it("falls back to the saved targets with no titles", () => {
    expect(botPrompt([])).toContain("roles that match my target titles");
  });

  // M — Many
  it("names every title and the MCP tool", () => {
    const prompt = botPrompt(["VP Design", "Head of Design"]);
    expect(prompt).toContain("VP Design or Head of Design roles");
    expect(prompt).toContain("add_pending_job");
  });
});

describe("claudeCodeCommand", () => {
  // O — One
  it("points Claude Code at this install with the key as a header", () => {
    expect(claudeCodeCommand("https://dh.example.com")).toBe('claude mcp add --transport http deckhand https://dh.example.com/api/mcp --header "Authorization: Bearer dk_..."');
  });
});

describe("FindJobs", () => {
  // Z — Zero
  it("shows a loading state until the plan arrives", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    render(<FindJobs />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading searches");
  });

  // O — One
  it("lists the searches and what they cost before anything runs", async () => {
    const fetchMock = mockApi({ status: 200, body: ANTHROPIC });
    render(<FindJobs />);
    expect(await screen.findByText(PASSES[0].query)).toBeInTheDocument();
    expect(screen.getByText(/up to 6 web searches/)).toBeInTheDocument();
    expect(screen.getByText(/\$10 per 1,000 web searches/)).toBeInTheDocument();
    expect(screen.getByText(/scored when you open the inbox/)).toBeInTheDocument();
    expect(postedIndexes(fetchMock)).toEqual([]);
  });

  // M — Many
  it("runs each search in turn and reports the totals", async () => {
    const fetchMock = mockApi({ status: 200, body: ANTHROPIC }, [{ status: 200, body: step(0) }, { status: 200, body: step(1) }]);
    render(<FindJobs />);
    fireEvent.click(await screen.findByRole("button", { name: "Run 2 searches" }));
    expect(await screen.findByText("Added 2 new jobs to your inbox.")).toBeInTheDocument();
    expect(screen.getByText("2 listings were already on your board.")).toBeInTheDocument();
    expect(screen.getByText("Used 6 web searches and 18,000 tokens.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open your inbox" })).toHaveAttribute("href", "/?view=inbox");
    expect(postedIndexes(fetchMock)).toEqual([0, 1]);
  });

  // B — Boundary
  it("says so when a run finds nothing new", async () => {
    mockApi({ status: 200, body: { ...ANTHROPIC, passes: [PASSES[0]] } }, [{ status: 200, body: { ...step(0), next: null, found: 0, added: 0, tokens: 0 } }]);
    render(<FindJobs />);
    fireEvent.click(await screen.findByRole("button", { name: "Run 1 search" }));
    expect(await screen.findByText("No new jobs this time.")).toBeInTheDocument();
    expect(screen.getByText("Used 3 web searches.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open your inbox" })).not.toBeInTheDocument();
  });

  // E — Exception
  it("stops and keeps the totals when a search fails", async () => {
    mockApi({ status: 200, body: ANTHROPIC }, [{ status: 200, body: step(0) }, { status: 409, body: { error: "No AI key" } }]);
    render(<FindJobs />);
    fireEvent.click(await screen.findByRole("button", { name: "Run 2 searches" }));
    expect(await screen.findByText("The search stopped")).toBeInTheDocument();
    expect(screen.getByText("No AI key")).toBeInTheDocument();
    expect(screen.getByText("Added 1 new job to your inbox.")).toBeInTheDocument();
  });

  it("runs once on its own when setup sent the person here, then clears the flag", async () => {
    window.history.replaceState(null, "", "/?view=inbox&tab=find&run=first");
    const fetchMock = mockApi({ status: 200, body: ANTHROPIC }, [{ status: 200, body: step(0) }, { status: 200, body: step(1) }]);
    render(<FindJobs />);
    expect(await screen.findByText("Added 2 new jobs to your inbox.")).toBeInTheDocument();
    expect(postedIndexes(fetchMock)).toEqual([0, 1]);
    expect(window.location.search).toBe("?view=inbox&tab=find");
  });

  it("doesn't run on its own when the plan can't run", async () => {
    window.history.replaceState(null, "", "/?view=inbox&tab=find&run=first");
    const fetchMock = mockApi({ status: 200, body: { ...ANTHROPIC, needsKey: true } });
    render(<FindJobs />);
    expect(await screen.findByText("Add an AI key first")).toBeInTheDocument();
    expect(postedIndexes(fetchMock)).toEqual([]);
  });

  it("shows an error when the plan can't load", async () => {
    mockApi({ status: 500, body: { error: "boom" } });
    render(<FindJobs />);
    expect(await screen.findByText(/couldn't load your searches/)).toBeInTheDocument();
  });

  it("explains Brave's cost for other providers", async () => {
    mockApi({ status: 200, body: { ...ANTHROPIC, source: "brave", provider: "grok", searchesPerQuery: 1 } });
    render(<FindJobs />);
    expect(await screen.findByText(/Brave charges \$5 per 1,000 web searches, with about 1,000 free each month/)).toBeInTheDocument();
    expect(screen.getByText(/Your Grok key then reads the results/)).toBeInTheDocument();
  });

  it("points to the bot when no search source works", async () => {
    mockApi({ status: 200, body: { ...ANTHROPIC, source: null, provider: "openai", searchesPerQuery: 0 } });
    render(<FindJobs />);
    expect(await screen.findByText("Deckhand can't search with OpenAI yet")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Run/ })).not.toBeInTheDocument();
  });

  it("asks for target titles when there's nothing to search for", async () => {
    mockApi({ status: 200, body: { ...ANTHROPIC, passes: [], titles: [] } });
    render(<FindJobs />);
    expect(await screen.findByText("Nothing to search for yet")).toBeInTheDocument();
  });

  it("asks for an AI key when one is needed", async () => {
    mockApi({ status: 200, body: { ...ANTHROPIC, needsKey: true } });
    render(<FindJobs />);
    expect(await screen.findByText("Add an AI key first")).toBeInTheDocument();
  });

  // I — Interface
  it("shows the MCP setup with this install's address and the titles", async () => {
    mockApi({ status: 200, body: ANTHROPIC });
    render(<FindJobs />);
    expect(await screen.findByText(`${window.location.origin}/api/mcp`)).toBeInTheDocument();
    expect(screen.getByText(claudeCodeCommand(window.location.origin))).toBeInTheDocument();
    expect(screen.getByText(/if your dialog doesn.t show that section, use Claude Code/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "AI & bots > Bots" })).toHaveAttribute("href", "/ai/bots");
    expect(await screen.findByText(/Find open VP Design roles/)).toBeInTheDocument();
  });

  it("warns that bots need Supabase when the agent API is off", async () => {
    mockApi({ status: 200, body: ANTHROPIC }, [], { ...CAPS, agentApi: false });
    render(<FindJobs />);
    expect(await screen.findByText("Bots need the Supabase data backend")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(PASSES[0].query)).toBeInTheDocument());
  });
});
