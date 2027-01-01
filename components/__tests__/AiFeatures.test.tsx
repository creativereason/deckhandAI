import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import UsageWorkers from "@/components/ai-page/UsageWorkers";
import { PRESETS, presetCost, presetDescription } from "@/components/ai-page/usage-presets";
import { ScoreAllButton, ScoreJobButton } from "@/components/ScoreButtons";
import InboxView from "@/components/InboxView";
import type { PendingJob } from "@/lib/jobs";
import type { MonthlyEstimate } from "@/lib/usage-summary";
import { toast } from "sonner";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));
vi.mock("@/components/TriageView", () => ({ default: () => <div /> }));
vi.mock("@/components/find-jobs/FindJobs", () => ({ default: () => <div /> }));

const uses = (feature: string, monthlyUsd: number | null) => ({ feature, runsPerMonth: 10, avgCostPerRunUsd: monthlyUsd === null ? null : monthlyUsd / 10, monthlyUsd });
const estimate = (features: ReturnType<typeof uses>[], basedOnDays = 12) => ({ basedOnDays, features } as unknown as MonthlyEstimate);
const FULL = estimate([uses("score", 1), uses("summary", 0.5), uses("find-jobs", 2), uses("chat", 3)]);
const preset = (id: string) => PRESETS.find((p) => p.id === id)!;
const job = (extra: Partial<PendingJob> = {}): PendingJob => ({ id: "1", company: "Acme", role: "Designer", url: "", salary: "", notes: "", scrapeGroup: "remote", scrapeDate: "2026-01-01", ...extra });

function mockApi({ config = {}, agents = [] as object[], saveStatus = 200, score = { status: 200, body: { scored: 1 } as object } } = {}) {
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/agents") return new Response(JSON.stringify({ agents }));
    if (url === "/api/scrape/score-pending") return new Response(JSON.stringify(score.body), { status: score.status });
    if (init?.method === "PUT") return new Response("{}", { status: saveStatus });
    return new Response(JSON.stringify(config));
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
const saved = (fetch: ReturnType<typeof mockApi>) => JSON.parse(String(fetch.mock.calls.find(([, init]) => init?.method === "PUT")![1]!.body));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); localStorage.clear(); });

describe("preset cost", () => {
  // Z
  it("is unknown without usage, or with under a week of it", () => {
    expect(presetCost(preset("all"), {}, null)).toBeNull();
    expect(presetCost(preset("all"), {}, estimate(FULL.features as never, 6))).toBeNull();
  });

  // M
  it("leaves out what bots would do", () => {
    expect(presetCost(preset("all"), {}, FULL)).toBe(6.5);
    expect(presetCost(preset("split"), {}, FULL)).toBe(4);
    expect(presetCost(preset("bots"), {}, FULL)).toBe(3);
  });

  // B
  it("never guesses how often a button would be pressed, or use it has never seen", () => {
    expect(presetCost(preset("ask"), {}, FULL)).toBeNull();
    expect(presetCost(preset("all"), { ai_features: { "find-jobs": "bots" } }, estimate([uses("chat", 3)]))).toBeNull();
    expect(presetCost(preset("all"), {}, estimate([uses("chat", null)]))).toBeNull();
  });
});

describe("Who should do the everyday work", () => {
  it("shows the current choice, no amount without usage, and links to add a bot", async () => {
    mockApi();
    render(<UsageWorkers estimate={null} />);
    expect(await screen.findByRole("radio", { name: /Deckhand does it all/ })).toBeChecked();
    expect(document.body.textContent).not.toContain("$");
    expect(await screen.findByRole("link", { name: "Add a bot" })).toHaveAttribute("href", "/ai/bots");
  });

  it("saves only ai_features from a preset and keeps the other choices and settings", async () => {
    const fetch = mockApi({ config: { candidate: { name: "Ada" }, ai_features: { chat: "off" } }, agents: [{ revokedAt: null }] });
    render(<UsageWorkers estimate={null} />);
    fireEvent.click(await screen.findByRole("radio", { name: /My bots find and score/ }));
    await waitFor(() => expect(fetch.mock.calls.some(([, init]) => init?.method === "PUT")).toBe(true));
    expect(saved(fetch)).toEqual({ candidate: { name: "Ada" }, ai_features: { chat: "off", "find-jobs": "bots", summary: "bots", score: "bots" } });
    expect(screen.queryByRole("link", { name: "Add a bot" })).not.toBeInTheDocument();
  });

  it("offers each feature only its own choices and saves one at a time", async () => {
    const fetch = mockApi();
    render(<UsageWorkers estimate={FULL} />);
    fireEvent.click(await screen.findByRole("button", { name: "Choose feature by feature" }));
    const chat = screen.getByRole("combobox", { name: "Who does: Ask Deckhand" });
    expect([...chat.querySelectorAll("option")].map((o) => o.textContent)).toEqual(["Deckhand's AI", "Off"]);
    fireEvent.change(chat, { target: { value: "off" } });
    await waitFor(() => expect(saved(fetch).ai_features).toEqual({ chat: "off" }));
  });

  // E
  it("shows a failed save and puts the old choice back", async () => {
    mockApi({ saveStatus: 500 });
    render(<UsageWorkers estimate={null} />);
    fireEvent.click(await screen.findByRole("radio", { name: /only when I ask/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't save");
    expect(screen.getByRole("radio", { name: /Deckhand does it all/ })).toBeChecked();
  });
});

describe("manual scoring", () => {
  it("offers nothing for jobs that are already scored", () => {
    render(<><ScoreAllButton pending={[job({ fit: "good" })]} onUpdate={() => {}} /><ScoreJobButton job={job({ scoreRationale: "x" })} onUpdate={() => {}} /></>);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("asks for the one job and refreshes", async () => {
    const fetch = mockApi();
    const onUpdate = vi.fn();
    render(<ScoreJobButton job={job()} onUpdate={onUpdate} />);
    fireEvent.click(screen.getByRole("button", { name: "Score this job" }));
    await waitFor(() => expect(onUpdate).toHaveBeenCalled());
    expect(JSON.parse(String(fetch.mock.calls[0][1]!.body))).toEqual({ asked: true, job: { id: "1", company: "Acme", role: "Designer" } });
  });

  it("shows the server's words when scoring is refused", async () => {
    mockApi({ score: { status: 403, body: { error: "Job scoring is turned off." } } });
    render(<ScoreAllButton pending={[job()]} onUpdate={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Score 1 job" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Job scoring is turned off."));
  });

  it.each(["ask", "bots"])("puts Score N jobs in the Inbox when the choice is %s", async (score) => {
    mockApi({ config: { ai_features: { score } } });
    render(<InboxView pending={[job(), job({ id: "2" })]} onUpdate={() => {}} onBackToBoard={() => {}} />);
    expect(await screen.findByRole("button", { name: "Score 2 jobs" })).toBeInTheDocument();
  });

  it.each(["deckhand", "off"])("has no score button when the choice is %s", async (score) => {
    const fetch = mockApi({ config: { ai_features: { score } } });
    render(<InboxView pending={[job()]} onUpdate={() => {}} onBackToBoard={() => {}} />);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: /^Score/ })).not.toBeInTheDocument();
  });
});

describe("presetDescription", () => {
  const byId = (id: string) => PRESETS.find((p) => p.id === id)!;

  // Z — Zero
  it("returns the preset's own words when the daily search is off", () => {
    expect(presetDescription(byId("all"), false)).toBe(byId("all").description);
  });

  // O — One
  it("returns the weekday search, not 'when you start it', when the daily search is on", () => {
    expect(presetDescription(byId("all"), true)).toBe("Deckhand scores and summarizes new jobs by itself. Find jobs also searches every weekday morning.");
  });

  // B — Boundary: a preset that leaves finding to bots stops the daily search
  it("returns the preset's own words when bots do the finding", () => {
    expect(presetDescription(byId("split"), true)).toBe(byId("split").description);
  });
});
