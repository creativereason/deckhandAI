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

function lastCall(fetchMock: ReturnType<typeof mockApi>, method: string, url: string) {
  const call = fetchMock.mock.calls.filter(([u, init]) => u === url && (init?.method ?? "GET") === method).at(-1);
  return call ? JSON.parse(String(call[1]?.body)) : undefined;
}

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const NO_KEY = { configured: false, source: null, storable: true };

const imported = {
  candidate: { name: "Ada Lovelace", email: "ada@example.com", phone: "", website: "", linkedin: "" },
  titles: ["Head of Design", "Design Director"],
  profile: { name: "Ada Lovelace", experience: [{ company: "Analytical Co", role: "Design Director", start: "2021-03", end: null, bullets: [] }] },
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("OnboardingWizard", () => {
  // Z — Zero: a user can skip the AI key and the resume and still finish
  it("lets a new user skip the AI key and the resume", async () => {
    const fetchMock = mockApi({
      "GET /api/ai-key": () => ({ status: 200, body: NO_KEY }),
      "PUT /api/config": () => ({ status: 200, body: { ok: true } }),
    });
    const onComplete = vi.fn();
    render(<OnboardingWizard onComplete={onComplete} />);
    await screen.findByText(/Step 1 of 6/);

    click("Skip for now");
    expect(await screen.findByText(/Reading a resume needs an AI key/)).toBeInTheDocument();
    click("Skip for now");
    fireEvent.change(screen.getByLabelText(/First name/), { target: { value: "Ada" } });
    click("Continue");
    click("Continue");
    click("Continue");
    expect(await screen.findByText(/Add an AI key any time/)).toBeInTheDocument();
    click("Go to tracker");

    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    expect(fetchMock.mock.calls.some(([url]) => url === "/api/profile")).toBe(false);
  });

  // O — One: the key, the resume and the provider all land where they belong
  it("reads a resume, fills the later steps and saves the profile", async () => {
    const fetchMock = mockApi({
      "GET /api/ai-key": () => ({ status: 200, body: NO_KEY }),
      "POST /api/ai-key": () => ({ status: 200, body: { ok: true } }),
      "POST /api/profile/import": () => ({ status: 200, body: imported }),
      "GET /api/profile": () => ({ status: 200, body: { writing_rules: ["No em dashes"] } }),
      "PUT /api/profile": () => ({ status: 200, body: { ok: true } }),
      "PUT /api/config": () => ({ status: 200, body: { ok: true } }),
    });
    const onComplete = vi.fn();
    render(<OnboardingWizard onComplete={onComplete} />);
    await screen.findByText(/Step 1 of 6/);

    fireEvent.click(screen.getByRole("radio", { name: "OpenAI" }));
    fireEvent.change(screen.getByLabelText("API key"), { target: { value: "sk-openai" } });
    click("Check and save key");
    await screen.findByText(/A key is saved/);
    click("Continue");

    fireEvent.change(screen.getByLabelText("Or paste the text"), { target: { value: "Ada Lovelace, Design Director" } });
    click("Read my resume");
    expect(await screen.findByRole("status")).toHaveTextContent("Found 1 role and 0 schools.");
    click("Continue");

    expect(screen.getByLabelText(/First name/)).toHaveValue("Ada");
    expect(screen.getByLabelText("Last name")).toHaveValue("Lovelace");
    expect(screen.getByLabelText("Email")).toHaveValue("ada@example.com");
    click("Continue");
    click("Continue");
    expect(screen.getByLabelText("Target titles")).toHaveValue("Head of Design\nDesign Director");
    click("Continue");
    expect(screen.queryByText(/Add an AI key any time/)).not.toBeInTheDocument();
    click("Go to tracker");

    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    expect(lastCall(fetchMock, "PUT", "/api/config").ai).toEqual({ provider: "openai", model: "gpt-4o", base_url: null });
    expect(lastCall(fetchMock, "PUT", "/api/config").candidate.name).toBe("Ada Lovelace");
    expect(lastCall(fetchMock, "PUT", "/api/profile")).toEqual({ ...imported.profile, writing_rules: ["No em dashes"] });
  });

  // I — Interface: what the user typed is never overwritten by the resume
  it("keeps details the user already typed", async () => {
    mockApi({
      "GET /api/ai-key": () => ({ status: 200, body: { configured: true, source: "stored", storable: true } }),
      "POST /api/profile/import": () => ({ status: 200, body: imported }),
    });
    render(<OnboardingWizard onComplete={vi.fn()} />);
    await screen.findByText(/A key is saved/);
    click("Continue");
    click("Skip for now");
    fireEvent.change(screen.getByLabelText(/First name/), { target: { value: "Augusta" } });
    click("Back");

    fireEvent.change(screen.getByLabelText("Or paste the text"), { target: { value: "resume" } });
    click("Read my resume");
    await screen.findByRole("status");
    click("Continue");

    expect(screen.getByLabelText(/First name/)).toHaveValue("Augusta");
    expect(screen.getByLabelText("Email")).toHaveValue("ada@example.com");
  });

  // E — Exceptions: a failed read says why and leaves the step skippable
  it("shows why a resume couldn't be read", async () => {
    mockApi({
      "GET /api/ai-key": () => ({ status: 200, body: { configured: true, source: "env", storable: false } }),
      "POST /api/profile/import": () => ({ status: 400, body: { error: "No text was found in that file." } }),
    });
    render(<OnboardingWizard onComplete={vi.fn()} />);
    await screen.findByText(/comes from/);
    expect(screen.queryByRole("radiogroup", { name: "AI provider" })).not.toBeInTheDocument();
    click("Continue");

    fireEvent.change(screen.getByLabelText("Or paste the text"), { target: { value: "x" } });
    click("Read my resume");

    expect(await screen.findByRole("alert")).toHaveTextContent("No text was found");
    expect(screen.getByRole("button", { name: "Skip for now" })).toBeInTheDocument();
  });
});
