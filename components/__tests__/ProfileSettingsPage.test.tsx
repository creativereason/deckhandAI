import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import ProfileSettings from "@/app/settings/page";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const config = { candidate: { name: "Ada Lovelace", email: "ada@example.com" }, preferences: { titles: ["Head of Design"], locations: { hub_city: "Austin" } } };

function mockApi() {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "PUT") return new Response("{}", { status: 200 });
    const body = url === "/api/ai-key" ? { configured: true, source: "stored", storable: true } : url === "/api/config" ? config : {};
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Settings > Profile", () => {
  // O — One: the setup wizard can be run again from Settings and closed without saving
  it("opens the setup wizard from saved settings and closes it", async () => {
    mockApi();
    render(<ProfileSettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Run setup again" }));

    expect(await screen.findByText(/Step 1 of 8/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByText(/Step 1 of 8/)).not.toBeInTheDocument());
    expect(screen.getByLabelText("Name")).toHaveValue("Ada Lovelace");
  });

  // I — Interface: the local hub lives on Profile now and saves with the rest of the profile
  it("edits the local hub and saves it with the profile", async () => {
    mockApi();
    render(<ProfileSettings />);

    expect(await screen.findByLabelText("Hub city")).toHaveValue("Austin");
    fireEvent.change(screen.getByLabelText("State"), { target: { value: "tx" } });
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));

    await waitFor(() => {
      const put = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === "PUT");
      expect(JSON.parse(String(put?.[1]?.body)).preferences.locations).toMatchObject({ hub_city: "Austin", hub_state: "TX" });
    });
  });

  it("edits deal-breakers and companies to avoid, one per line", async () => {
    mockApi();
    render(<ProfileSettings />);
    fireEvent.change(await screen.findByLabelText("Deal-breakers"), { target: { value: "Ad tech\nGambling" } });
    fireEvent.change(screen.getByLabelText("Companies to avoid"), { target: { value: "Gambleco" } });
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));

    await waitFor(() => {
      const put = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === "PUT");
      expect(JSON.parse(String(put?.[1]?.body)).preferences).toMatchObject({ deal_breakers: ["Ad tech", "Gambling"], avoid_companies: ["Gambleco"] });
    });
  });
  it("doesn't show the form or allow a save when the settings can't be read", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "PUT") return new Response("{}", { status: 200 });
      if (url === "/api/config") return new Response(JSON.stringify({ error: "Couldn't read your settings. Try again." }), { status: 503, headers: { "Content-Type": "application/json" } });
      return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
    }));
    render(<ProfileSettings />);

    expect(await screen.findByText("Couldn't read your settings. Try again.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save profile" })).not.toBeInTheDocument();
    expect(vi.mocked(fetch).mock.calls.some(([, init]) => init?.method === "PUT")).toBe(false);
  });

  it("keeps the saved preferences and locations the form doesn't show", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "PUT") return new Response("{}", { status: 200 });
      const body = url === "/api/config" ? { ...config, preferences: { ...config.preferences, min_score: 70, locations: { hub_city: "Austin", unseen_zone: "north" } } } : {};
      return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    }));
    render(<ProfileSettings />);
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "Ada King" } });
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));

    await waitFor(() => {
      const put = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === "PUT");
      const saved = JSON.parse(String(put?.[1]?.body));
      expect(saved.candidate).toMatchObject({ name: "Ada King" });
      expect(saved.preferences).toMatchObject({ min_score: 70, locations: { hub_city: "Austin", unseen_zone: "north" } });
    });
  });
});
