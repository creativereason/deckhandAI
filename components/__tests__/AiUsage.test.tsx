import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import Usage from "@/components/ai-page/Usage";
import Overview from "@/components/ai-page/Overview";
import { usd } from "@/components/ai-page/money";

vi.mock("next/navigation", () => ({ usePathname: () => "/ai/usage" }));

const feature = (over: object) => ({ feature: "score", runs: 2, calls: 2, braveSearches: 0, costUsd: 0.004, unpricedCalls: 0, ...over });
const model = (over: object) => ({ provider: "anthropic", model: "claude-sonnet-4-6", label: "Claude Sonnet 4.6", freeTier: false, costUsd: 2, webSearchCostUsd: null, priceSource: "https://example.com/prices", priceCheckedOn: "2026-12-23", ...over });
const READY = {
  available: true,
  month: { since: "2026-12-01", features: [feature({})], costUsd: 0.004, unpricedCalls: 0 },
  brave: { searches: 0, freeSearches: 1000, freeUsed: 0, costBeyondCreditUsd: 0, note: "Only searches made in this app are counted.", source: "https://example.com/brave", checkedOn: "2026-12-23" },
  estimate: { basedOnDays: 12, features: [], monthlyUsd: 1.5, partial: false, brave: { searchesPerMonth: 0, costBeyondCreditUsd: 0 } },
  comparison: { days: 30, calls: 4, webSearchCalls: 0, excludedCalls: 0, models: [model({})] },
};
const EMPTY = { ...READY, month: { ...READY.month, features: [], costUsd: null }, estimate: null, comparison: { ...READY.comparison, calls: 0, models: [] } };
const CONFIG = { ai_effective: { provider: "anthropic", model: "claude-sonnet-4-6" } };

function mockApi(usage: unknown = READY, { status = 200, braveSearch = false } = {}) {
  const fetch = vi.fn(async (url: string) => {
    if (url === "/api/usage") return new Response(JSON.stringify(usage), { status });
    if (url === "/api/config") return new Response(JSON.stringify(CONFIG));
    if (url === "/api/agents") return new Response(JSON.stringify({ agents: [] }));
    return new Response(JSON.stringify({ scraping: { canScrape: false }, braveSearch }));
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("usd", () => {
  it.each([[0, "No charge"], [0.00001, "under $0.01"], [0.0099, "under $0.01"], [0.01, "$0.01"], [12.5, "$12.50"]])("writes %s as %s", (amount, text) => {
    expect(usd(amount)).toBe(text);
  });
});

describe("Usage and cost", () => {
  // Z
  it("says it is loading before anything arrives", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    render(<Usage />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading usage");
  });

  it("says nothing is recorded yet, shows no monthly amount and lists the prices", async () => {
    mockApi(EMPTY);
    render(<Usage />);
    expect(await screen.findByText("No AI use recorded yet")).toBeInTheDocument();
    expect(screen.queryByText(/a month/)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Model prices" })).toBeInTheDocument();
  });

  // O
  it("names the feature and never writes a small cost as zero", async () => {
    mockApi();
    render(<Usage />);
    const row = (await screen.findByText("Fit scores")).closest("li")!;
    expect(row).toHaveTextContent("2 runs");
    expect(row).toHaveTextContent("under $0.01");
    expect(document.body.textContent).not.toContain("$0.00");
    expect(screen.getByText(/provider's bill is the real number/)).toBeInTheDocument();
    expect(screen.getByText(/Bots use their own accounts/)).toBeInTheDocument();
  });

  // M
  it("lists models cheapest first, marks the current one and keeps web search apart", async () => {
    mockApi({ ...READY, comparison: { days: 30, calls: 4, webSearchCalls: 2, excludedCalls: 1, models: [
      model({ webSearchCostUsd: 3 }),
      model({ provider: "gemini", model: "g", label: "Gemini", costUsd: null, freeTier: true }),
      model({ provider: "openai", model: "o", label: "Luna", costUsd: 0.2 }),
    ] } });
    render(<Usage />);
    const list = within(await screen.findByRole("list", { name: "Models" }));
    const rows = list.getAllByRole("listitem");
    expect(rows.map((r) => r.querySelector("span")?.textContent)).toEqual(["Luna", "Claude Sonnet 4.6", "Gemini"]);
    expect(await within(rows[1]).findByText("Current")).toBeInTheDocument();
    expect(rows[1]).toHaveTextContent("Web search calls: $3.00");
    expect(rows[2]).toHaveTextContent("Free tier");
    expect(rows[2]).toHaveTextContent("Can't compare");
    expect(screen.getByText(/Each row adds that cost only for models that run their own search/)).toBeInTheDocument();
    expect(screen.queryByText(/Claude's web search/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Change model" })).toHaveAttribute("href", "/ai/setup");
  });

  // B
  it("doesn't project a month from under 7 days", async () => {
    mockApi({ ...READY, estimate: { ...READY.estimate, basedOnDays: 6 } });
    render(<Usage />);
    expect(await screen.findByText(/A monthly estimate appears after a week/)).toBeInTheDocument();
    expect(screen.queryByText(/at the pace of/)).not.toBeInTheDocument();
  });

  it("labels the estimate as monthly from 7 days and says when it is low", async () => {
    mockApi({ ...READY, estimate: { ...READY.estimate, basedOnDays: 7, partial: true } });
    render(<Usage />);
    expect(await screen.findByText("About $1.50 a month")).toBeInTheDocument();
    expect(screen.getByText(/at the pace of the last 7 days/)).toBeInTheDocument();
    expect(screen.getByText(/this total is low/)).toBeInTheDocument();
  });

  it("states unpriced requests in words", async () => {
    mockApi({ ...READY, month: { since: "", features: [feature({ costUsd: null, unpricedCalls: 2 })], costUsd: null, unpricedCalls: 2 } });
    render(<Usage />);
    expect(await screen.findByText(/aren't in the total/)).toHaveTextContent("2 requests have no known price");
    expect(screen.getAllByText("Price unknown")).toHaveLength(2);
  });

  it("hides Brave when there are no searches and no key", async () => {
    mockApi();
    render(<Usage />);
    await screen.findByText("Fit scores");
    expect(screen.queryByRole("heading", { name: "Brave Search" })).not.toBeInTheDocument();
  });

  it("shows Brave when there's a key, even with no searches", async () => {
    mockApi(EMPTY, { braveSearch: true });
    render(<Usage />);
    expect(await screen.findByRole("heading", { name: "Brave Search" })).toBeInTheDocument();
    expect(screen.getByText(/0 of about 1,000 free searches/)).toBeInTheDocument();
  });

  // E
  it("shows the server's reason and the prices when history is unavailable", async () => {
    mockApi({ available: false, reason: "github", message: "Usage history isn't kept with a GitHub data repo." });
    render(<Usage />);
    expect(await screen.findByText("Usage history isn't kept with a GitHub data repo.")).toBeInTheDocument();
    expect(screen.getByText(/Claude Sonnet 4.6/)).toBeInTheDocument();
    expect(screen.getAllByText(/Checked 2026-12-23/).length).toBeGreaterThan(0);
  });

  it("offers to try again when loading fails", async () => {
    const fetch = mockApi({ error: "x" }, { status: 500 });
    render(<Usage />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await screen.findByRole("button", { name: "Try again" });
    expect(fetch.mock.calls.filter(([url]) => url === "/api/usage")).toHaveLength(2);
  });
});

describe("AI cost card on the overview", () => {
  it("shows this month's cost and links to the tab", async () => {
    mockApi();
    render(<Overview />);
    expect(await screen.findByText("Deckhand's AI this month")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See usage and cost" })).toHaveAttribute("href", "/ai/usage");
  });

  it("stays out of the way with no history", async () => {
    mockApi(EMPTY);
    render(<Overview />);
    await screen.findByText("No bots yet");
    expect(screen.queryByText("Deckhand's AI this month")).not.toBeInTheDocument();
  });
});
