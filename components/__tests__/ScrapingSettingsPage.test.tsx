import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import ScrapingSettings from "@/app/settings/scraping/page";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const CAPABILITIES = { scraping: { canScrape: true, message: "" } };

function mockApi(config: Record<string, unknown>, status = 200) {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "PUT") return new Response("{}", { status: 200 });
    if (url === "/api/config") return new Response(JSON.stringify(config), { status, headers: { "Content-Type": "application/json" } });
    if (url === "/api/capabilities") return new Response(JSON.stringify(CAPABILITIES), { status: 200, headers: { "Content-Type": "application/json" } });
    if (url === "/api/scrape-targets") return new Response(JSON.stringify({ remote: [], local: [] }), { status: 200, headers: { "Content-Type": "application/json" } });
    return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
  }));
}

const putBody = () => JSON.parse(String(vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === "PUT")?.[1]?.body));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Settings > Scraping", () => {
  it("doesn't show the schedule or allow a save when the settings can't be read", async () => {
    mockApi({ error: "Couldn't read your settings. Try again." }, 503);
    render(<ScrapingSettings />);

    expect(await screen.findByText("Couldn't read your settings. Try again.")).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "Scrape schedule" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save schedule" })).not.toBeInTheDocument();
    expect(vi.mocked(fetch).mock.calls.some(([, init]) => init?.method === "PUT")).toBe(false);
  });

  it("keeps the saved scrape settings the form doesn't show", async () => {
    mockApi({ scraping: { schedule: "0 9 * * *", timeout_minutes: 30 }, candidate: { name: "Ada Lovelace" } });
    render(<ScrapingSettings />);
    fireEvent.click(await screen.findByRole("radio", { name: /Twice daily/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save schedule" }));

    await waitFor(() => expect(putBody().scraping).toMatchObject({ schedule: "0 9,17 * * 1-5", timeout_minutes: 30 }));
    expect(putBody().candidate).toEqual({ name: "Ada Lovelace" });
  });
});
