import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import AiKeyForm, { type AiKeyState } from "@/components/settings/AiKeyForm";

const anthropic = { provider: "anthropic" as const, model: "claude-sonnet-4-6" };
const empty: AiKeyState = { configured: false, source: null, storable: true };

function respond(status: number, body: unknown) {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AiKeyForm", () => {
  // Z — Zero: nothing to save until a key is typed
  it("keeps the save button off until a key is entered", () => {
    render(<AiKeyForm ai={anthropic} keyState={empty} onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Check and save key" })).toBeDisabled();
    expect(screen.getByRole("link", { name: /Anthropic Console/ })).toHaveAttribute("href", "https://platform.claude.com/keys/api-keys");
    expect(screen.getByRole("link", { name: /Step-by-step instructions/ })).toHaveAttribute("href", expect.stringContaining("before-you-start.md#get-your-ai-key"));
  });

  // O — One: a working key is checked, saved and reported as stored
  it("saves a key the provider accepts", async () => {
    const fetchMock = respond(200, { ok: true });
    const onChange = vi.fn();
    render(<AiKeyForm ai={anthropic} keyState={empty} onChange={onChange} />);

    fireEvent.change(screen.getByLabelText("API key"), { target: { value: "sk-ant-good" } });
    fireEvent.click(screen.getByRole("button", { name: "Check and save key" }));

    await waitFor(() => expect(onChange).toHaveBeenCalledWith({ configured: true, source: "stored", storable: true }));
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ apiKey: "sk-ant-good", provider: "anthropic", model: "claude-sonnet-4-6" });
  });

  // E — Exceptions: a rejected key stays unsaved and the reason shows under the field
  it("shows why a key was turned down", async () => {
    respond(400, { error: "The provider turned this key down. Check that you copied all of it." });
    const onChange = vi.fn();
    render(<AiKeyForm ai={anthropic} keyState={empty} onChange={onChange} />);

    fireEvent.change(screen.getByLabelText("API key"), { target: { value: "sk-bad" } });
    fireEvent.click(screen.getByRole("button", { name: "Check and save key" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("turned this key down");
    expect(onChange).not.toHaveBeenCalled();
  });

  // M — Many: a saved key can be replaced or removed
  it("removes a saved key", async () => {
    const fetchMock = respond(200, { ok: true });
    const onChange = vi.fn();
    render(<AiKeyForm ai={anthropic} keyState={{ configured: true, source: "stored", storable: true }} onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: "Remove key" }));

    await waitFor(() => expect(onChange).toHaveBeenCalledWith({ configured: false, source: null, storable: true }));
    expect(fetchMock.mock.calls[0][1]?.method).toBe("DELETE");
  });

  it("shows the form again to replace a saved key", () => {
    render(<AiKeyForm ai={anthropic} keyState={{ configured: true, source: "stored", storable: true }} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Replace key" }));
    expect(screen.getByLabelText("API key")).toBeInTheDocument();
  });

  // B — Boundary: where the key lives in the environment, there's no form
  it("says the key comes from the environment", () => {
    render(<AiKeyForm ai={anthropic} keyState={{ configured: true, source: "env", storable: true }} onChange={vi.fn()} />);
    expect(screen.getByText(/comes from/)).toBeInTheDocument();
    expect(screen.queryByLabelText("API key")).not.toBeInTheDocument();
  });

  it("explains the environment variable on a setup that can't store a key", () => {
    render(<AiKeyForm ai={anthropic} keyState={{ configured: false, source: null, storable: false }} onChange={vi.fn()} />);
    expect(screen.getByText(/keeps the key in the/)).toBeInTheDocument();
    expect(screen.queryByLabelText("API key")).not.toBeInTheDocument();
  });

  it("needs no key for Ollama", () => {
    render(<AiKeyForm ai={{ provider: "ollama" }} keyState={empty} onChange={vi.fn()} />);
    expect(screen.getByText(/doesn't need a key/)).toBeInTheDocument();
  });
});
