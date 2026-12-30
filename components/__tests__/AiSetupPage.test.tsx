import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { toast } from "sonner";
import AiSetupPage from "@/app/ai/setup/page";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const CAPS = { scraping: { canScrape: false }, braveSearch: false, webSearch: true, agentApi: true };

function mockApi(initial: Record<string, unknown>, opts: { caps?: object; putOk?: boolean } = {}) {
  let stored = initial;
  const puts: Record<string, unknown>[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "PUT") {
      if (opts.putOk === false) return new Response("disk full", { status: 500 });
      stored = JSON.parse(String(init.body));
      puts.push(stored);
      return new Response("{}");
    }
    return new Response(JSON.stringify(url === "/api/capabilities" ? (opts.caps ?? CAPS) : stored));
  }));
  return puts;
}

const both = { caps: { ...CAPS, braveSearch: true } };
const ANTHROPIC = { ai_effective: { provider: "anthropic" } };

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.mocked(toast.error).mockClear(); });

describe("AI & bots > Setup", () => {
  it("holds the AI provider, model, key and search service", async () => {
    mockApi(ANTHROPIC);
    render(<AiSetupPage />);
    expect(await screen.findByRole("heading", { name: "AI provider" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Model" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "API key" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Search service" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Find jobs" })).toHaveAttribute("href", "/?view=inbox&tab=find");
  });

  it("explains when web search isn't set up", async () => {
    mockApi({}, { caps: { ...CAPS, webSearch: false } });
    render(<AiSetupPage />);
    expect(await screen.findByText("Web search isn't set up yet")).toBeInTheDocument();
  });

  it("saves Brave when it's picked, keeping the rest of the config", async () => {
    const puts = mockApi({ ...ANTHROPIC, search_companies: [{ company: "Globex" }] }, both);
    render(<AiSetupPage />);
    fireEvent.click(await screen.findByRole("radio", { name: /Brave/ }));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toMatchObject({ search_source: "brave", search_companies: [{ company: "Globex" }] });
  });

  // B — the two halves of this page save the same config, so neither may undo the other
  it("keeps the picked search service when the model is saved afterwards", async () => {
    const puts = mockApi({ ...ANTHROPIC, ai: { provider: "anthropic" } }, both);
    render(<AiSetupPage />);
    fireEvent.click(await screen.findByRole("radio", { name: /Brave/ }));
    await waitFor(() => expect(puts).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "Save model settings" }));
    await waitFor(() => expect(puts).toHaveLength(2));
    expect(puts[1]).toMatchObject({ search_source: "brave", ai: { provider: "anthropic" } });
  });

  it("keeps the old choice when the save fails", async () => {
    mockApi(ANTHROPIC, { ...both, putOk: false });
    render(<AiSetupPage />);
    fireEvent.click(await screen.findByRole("radio", { name: /Brave/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Save failed: disk full"));
    expect(screen.getByRole("radio", { name: /^Anthropic.*Claude searches/ })).toBeChecked();
  });

  it("says how to get the cheaper option when there's no Brave key", async () => {
    mockApi(ANTHROPIC);
    render(<AiSetupPage />);
    expect(await screen.findByText(/BRAVE_SEARCH_API_KEY/)).toBeInTheDocument();
  });

  it("offers no search choice to other providers, which can only use Brave", async () => {
    mockApi({ ai_effective: { provider: "gemini" } }, both);
    render(<AiSetupPage />);
    await screen.findByRole("heading", { name: "AI provider" });
    await screen.findByRole("link", { name: "Find jobs" });
    expect(screen.queryByRole("heading", { name: "Search service" })).not.toBeInTheDocument();
  });
});
