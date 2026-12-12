import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import OnboardingWizard from "@/components/OnboardingWizard";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

type Handler = (init?: RequestInit) => { status: number; body: unknown };

function mockApi(routes: Record<string, Handler>) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${url}`;
    const handler = routes[key];
    if (!handler) throw new Error(`Unexpected request: ${key}`);
    const { status, body } = handler(init);
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function goToAiStep() {
  fireEvent.change(screen.getByLabelText(/First name/), { target: { value: "Ada" } });
  for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByText(/Step 4 of 5/);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("OnboardingWizard", () => {
  // Z — Zero: the AI step can be skipped, and the last step says where to add the key later
  it("lets a new user skip the AI key", async () => {
    mockApi({
      "GET /api/ai-key": () => ({ status: 200, body: { configured: false, source: null, storable: true } }),
      "PUT /api/config": () => ({ status: 200, body: { ok: true } }),
    });
    render(<OnboardingWizard onComplete={vi.fn()} />);
    await goToAiStep();

    fireEvent.click(screen.getByRole("button", { name: "Skip for now" }));

    expect(await screen.findByText(/Add an AI key any time/)).toBeInTheDocument();
  });

  // O — One: the chosen provider is saved with the profile
  it("saves the picked provider with the rest of the setup", async () => {
    const fetchMock = mockApi({
      "GET /api/ai-key": () => ({ status: 200, body: { configured: false, source: null, storable: true } }),
      "POST /api/ai-key": () => ({ status: 200, body: { ok: true } }),
      "PUT /api/config": () => ({ status: 200, body: { ok: true } }),
    });
    const onComplete = vi.fn();
    render(<OnboardingWizard onComplete={onComplete} />);
    await goToAiStep();

    fireEvent.click(screen.getByRole("radio", { name: "OpenAI" }));
    fireEvent.change(screen.getByLabelText("API key"), { target: { value: "sk-openai" } });
    fireEvent.click(screen.getByRole("button", { name: "Check and save key" }));
    await screen.findByText(/A key is saved/);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.queryByText(/Add an AI key any time/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Go to tracker" }));

    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    const put = fetchMock.mock.calls.find(([url, init]) => url === "/api/config" && init?.method === "PUT");
    expect(JSON.parse(String(put?.[1]?.body)).ai).toEqual({ provider: "openai", model: "gpt-4o", base_url: null });
    const post = fetchMock.mock.calls.find(([url, init]) => url === "/api/ai-key" && init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body)).provider).toBe("openai");
  });

  // B — Boundary: a key from the environment needs no picker
  it("skips the picker when the key comes from the environment", async () => {
    mockApi({ "GET /api/ai-key": () => ({ status: 200, body: { configured: true, source: "env", storable: false } }) });
    render(<OnboardingWizard onComplete={vi.fn()} />);
    await goToAiStep();

    await screen.findByText(/comes from/);
    expect(screen.queryByRole("radiogroup", { name: "AI provider" })).not.toBeInTheDocument();
  });
});
