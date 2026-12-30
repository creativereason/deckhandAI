import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import ModelSettings from "@/components/settings/ModelSettings";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

function mockApi(config: Record<string, unknown>, status = 200) {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "PUT") return new Response("{}", { status: 200 });
    if (url !== "/api/config") return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
    return new Response(JSON.stringify(config), { status, headers: { "Content-Type": "application/json" } });
  }));
}

const putBody = () => JSON.parse(String(vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === "PUT")?.[1]?.body));
const KEY_SAVED = { ai_key_configured: true, ai_key_source: "stored", ai_key_storable: true, ai_effective: { provider: "anthropic", model: "claude-old" }, ai_env_locked: { provider: false, model: false, base_url: false } };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AI & bots > Model", () => {
  it("doesn't show the model form or allow a save when the settings can't be read", async () => {
    mockApi({ error: "Couldn't read your settings. Try again." }, 503);
    render(<ModelSettings />);

    expect(await screen.findByText("Couldn't read your settings. Try again.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Model name")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save model settings" })).not.toBeInTheDocument();
    expect(vi.mocked(fetch).mock.calls.some(([, init]) => init?.method === "PUT")).toBe(false);
  });

  it("keeps the saved AI settings the form doesn't show", async () => {
    mockApi({ ...KEY_SAVED, ai: { provider: "anthropic", model: "claude-old", base_url: null, unseenAiSetting: "kept" } });
    render(<ModelSettings />);
    fireEvent.change(await screen.findByLabelText("Model name"), { target: { value: "claude-new" } });
    fireEvent.click(screen.getByRole("button", { name: "Save model settings" }));

    await waitFor(() => expect(putBody().ai).toEqual({ provider: "anthropic", model: "claude-new", base_url: null, unseenAiSetting: "kept" }));
  });
});
