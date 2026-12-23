import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { toast } from "sonner";
import SearchSettings from "@/app/settings/search/page";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const CAPS = { scraping: { canScrape: false, reason: "serverless", message: "no browser" }, braveSearch: false, webSearch: true, agentApi: true };
type Put = { url: string; body: Record<string, unknown> };

function mockApi(config: Record<string, unknown>, opts: { caps?: object; putOk?: boolean } = {}) {
  const puts: Put[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "PUT") {
      puts.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(opts.putOk === false ? "disk full" : "{}", { status: opts.putOk === false ? 500 : 200 });
    }
    const body = url === "/api/capabilities" ? (opts.caps ?? CAPS) : config;
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  }));
  return puts;
}

async function addCompany(company: string, careers = "") {
  fireEvent.click(await screen.findByRole("button", { name: "Add company" }));
  fireEvent.change(screen.getByLabelText(/^Company/), { target: { value: company } });
  if (careers) fireEvent.change(screen.getByLabelText(/^Careers page/), { target: { value: careers } });
  fireEvent.click(screen.getAllByRole("button", { name: "Add company" }).at(-1)!);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.mocked(toast.error).mockClear();
});

describe("Settings > Search", () => {
  // Z — Zero: no companies yet, and a way to search now
  it("shows an empty company list and links to Find jobs", async () => {
    mockApi({ preferences: { titles: ["Head of Design"] } });
    render(<SearchSettings />);

    expect(await screen.findByText("No companies yet")).toBeInTheDocument();
    expect(screen.getByText("Open Find jobs").closest("a")).toHaveAttribute("href", "/find-jobs");
    expect(screen.queryByText("Web search isn't set up yet")).not.toBeInTheDocument();
  });

  // O — One: adding a company saves it to config with the rest of the settings kept
  it("adds a company with its careers page and saves the config", async () => {
    const puts = mockApi({ preferences: { titles: ["Head of Design"] } });
    render(<SearchSettings />);
    await addCompany(" Acme ", "https://www.acme.com/careers");

    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0].body).toEqual({ preferences: { titles: ["Head of Design"] }, search_companies: [{ company: "Acme", careers_url: "https://www.acme.com/careers" }] });
    expect(await screen.findByText("Searches acme.com")).toBeInTheDocument();
  });

  // M — Many: each company shows where it's searched, and removing one saves the rest
  it("lists companies and removes one", async () => {
    const puts = mockApi({ search_companies: [{ company: "Acme", careers_url: "https://careers.acme.com" }, { company: "Globex" }] });
    render(<SearchSettings />);

    expect(await screen.findByText("Searches careers.acme.com")).toBeInTheDocument();
    expect(screen.getByText("Searches the whole web for this company")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove Acme" }));

    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0].body.search_companies).toEqual([{ company: "Globex" }]);
    await waitFor(() => expect(screen.queryByText("Acme")).not.toBeInTheDocument());
  });

  // B — Boundary: a company needs a name, so nothing saves without one
  it("refuses a company with no name", async () => {
    const puts = mockApi({});
    render(<SearchSettings />);
    await addCompany("   ");

    expect(toast.error).toHaveBeenCalledWith("Add the company's name");
    expect(puts).toHaveLength(0);
  });

  // I — Interface: without a way to search, the page says what would set it up
  it("explains when web search isn't set up", async () => {
    mockApi({}, { caps: { ...CAPS, webSearch: false } });
    render(<SearchSettings />);

    expect(await screen.findByText("Web search isn't set up yet")).toBeInTheDocument();
  });

  describe("choosing a search service", () => {
    const both = { caps: { ...CAPS, braveSearch: true } };

    it("saves Brave when it's picked, keeping the rest of the config", async () => {
      const puts = mockApi({ ai_effective: { provider: "anthropic" }, search_companies: [{ company: "Globex" }] }, both);
      render(<SearchSettings />);
      expect(await screen.findByRole("radio", { name: /Anthropic/ })).toBeChecked();
      fireEvent.click(screen.getByRole("radio", { name: /Brave/ }));

      await waitFor(() => expect(puts).toHaveLength(1));
      expect(puts[0].body).toMatchObject({ search_source: "brave", search_companies: [{ company: "Globex" }] });
      await waitFor(() => expect(screen.getByRole("radio", { name: /Brave/ })).toBeChecked());
    });

    it("keeps the old choice when the save fails", async () => {
      mockApi({ ai_effective: { provider: "anthropic" } }, { ...both, putOk: false });
      render(<SearchSettings />);
      fireEvent.click(await screen.findByRole("radio", { name: /Brave/ }));

      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Save failed: disk full"));
      expect(screen.getByRole("radio", { name: /Anthropic/ })).toBeChecked();
    });

    it("says how to get the cheaper option when there's no Brave key", async () => {
      mockApi({ ai_effective: { provider: "anthropic" } });
      render(<SearchSettings />);
      expect(await screen.findByText(/BRAVE_SEARCH_API_KEY/)).toBeInTheDocument();
      expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    });

    it("offers no choice to other providers, which can only use Brave", async () => {
      mockApi({ ai_effective: { provider: "gemini" } }, both);
      render(<SearchSettings />);
      expect(await screen.findByText("No companies yet")).toBeInTheDocument();
      expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    });
  });

  // E — Exceptions: a failed save keeps the form open and the list unchanged
  it("keeps the form open when the save fails", async () => {
    mockApi({}, { putOk: false });
    render(<SearchSettings />);
    await addCompany("Acme");

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Save failed: disk full"));
    expect(screen.getByText("New company")).toBeInTheDocument();
    expect(screen.queryByText("Searches the whole web for this company")).not.toBeInTheDocument();
  });

  // E — Exceptions: a config that won't load still shows an empty list
  it("shows an empty list when the config fails to load", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url === "/api/config" ? Promise.reject(new Error("offline")) : new Response(JSON.stringify(CAPS)))));
    render(<SearchSettings />);

    expect(await screen.findByText("No companies yet")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Failed to load config");
  });
});
