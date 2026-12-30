import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import ExportSettings from "@/app/settings/export/page";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

function mockApi(config: Record<string, unknown>, status = 200) {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "PUT") return new Response("{}", { status: 200 });
    if (url !== "/api/config") return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
    return new Response(JSON.stringify(config), { status, headers: { "Content-Type": "application/json" } });
  }));
}

const putBody = () => JSON.parse(String(vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === "PUT")?.[1]?.body));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Settings > Export", () => {
  it("doesn't show the style or allow a save when the settings can't be read", async () => {
    mockApi({ error: "Couldn't read your settings. Try again." }, 503);
    render(<ExportSettings />);

    expect(await screen.findByText("Couldn't read your settings. Try again.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Font")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save export settings" })).not.toBeInTheDocument();
    expect(vi.mocked(fetch).mock.calls.some(([, init]) => init?.method === "PUT")).toBe(false);
  });

  it("keeps the saved export settings the form doesn't show", async () => {
    mockApi({ export: { font: "Garamond", accentColor: "#123456", unseenStyle: "kept" }, scraping: { schedule: "0 8 * * 1-5" } });
    render(<ExportSettings />);
    fireEvent.change(await screen.findByLabelText("Font"), { target: { value: "Georgia" } });
    fireEvent.click(screen.getByRole("button", { name: "Save export settings" }));

    await waitFor(() => expect(putBody().export).toEqual({ font: "Georgia", accentColor: "#123456", unseenStyle: "kept" }));
    expect(putBody().scraping).toEqual({ schedule: "0 8 * * 1-5" });
  });
});
