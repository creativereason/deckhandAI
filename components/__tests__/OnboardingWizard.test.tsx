import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const checklistRow = (label: string) =>
  within(screen.getByRole("list", { name: "What the AI will use" })).getByText(label).closest("li");
const ok = (body: unknown = { ok: true }) => () => ({ status: 200, body });
const NO_KEY = { configured: false, source: null, storable: true };
const SAVED_KEY = { configured: true, source: "stored", storable: true };

const imported = {
  candidate: { name: "Ada Lovelace", email: "ada@example.com", phone: "", website: "", linkedin: "" },
  location: { city: "London", state: "UK" },
  titles: ["Head of Design", "Design Director"],
  profile: {
    name: "Ada Lovelace",
    title: "Design Director",
    strengthGroups: [{ label: "Skills", items: ["Design systems"] }],
    experience: [{ company: "Analytical Co", role: "Design Director", start: "2021-03", end: null, bullets: [] }],
  },
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("OnboardingWizard", () => {
  // Z — Zero: a user can skip the AI key and the resume and still finish
  it("lets a new user skip the AI key and the resume", async () => {
    const fetchMock = mockApi({
      "GET /api/ai-key": ok(NO_KEY),
      "GET /api/profile": ok({}),
      "PUT /api/config": ok(),
      "PUT /api/profile": ok(),
    });
    const onComplete = vi.fn();
    render(<OnboardingWizard onComplete={onComplete} />);
    await screen.findByText(/Step 1 of 8/);

    click("Skip for now");
    expect(await screen.findByText(/Reading a resume needs an AI key/)).toBeInTheDocument();
    click("Skip for now");
    type(/First name/, "Ada");
    for (let i = 0; i < 5; i++) click("Continue");

    expect(screen.getByText(/Step 8 of 8/)).toBeInTheDocument();
    expect(screen.getByText(/Add an AI key any time/)).toBeInTheDocument();
    expect(checklistRow("Target titles")).toHaveTextContent("None yet");
    expect(checklistRow("Work history")).toHaveTextContent("No roles yet");
    click("Go to tracker");

    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    expect(lastCall(fetchMock, "PUT", "/api/profile")).toEqual({ name: "Ada" });
  });

  // O — One: the key, the resume and every edited step land where they belong
  it("reads a resume, walks through each step and saves the edited profile", async () => {
    const fetchMock = mockApi({
      "GET /api/ai-key": ok(NO_KEY),
      "GET /api/profile": ok({ writing_rules: ["No em dashes"] }),
      "POST /api/ai-key": ok(),
      "POST /api/profile/import": ok(imported),
      "PUT /api/profile": ok(),
      "PUT /api/config": ok(),
    });
    const onComplete = vi.fn();
    render(<OnboardingWizard onComplete={onComplete} />);
    await screen.findByText(/Step 1 of 8/);

    fireEvent.click(screen.getByRole("radio", { name: "OpenAI" }));
    type("API key", "sk-openai");
    click("Check and save key");
    await screen.findByText(/A key is saved/);
    click("Continue");

    type("Or paste the text", "Ada Lovelace, Design Director");
    click("Read my resume");
    expect(await screen.findByRole("status")).toHaveTextContent("Found 1 role and 0 schools.");
    click("Continue");

    expect(screen.getByLabelText(/First name/)).toHaveValue("Ada");
    expect(screen.getByLabelText("Last name")).toHaveValue("Lovelace");
    expect(screen.getByLabelText("Email")).toHaveValue("ada@example.com");
    click("Continue");
    expect(screen.getByLabelText("City")).toHaveValue("London");
    click("Continue");
    expect(screen.getByLabelText(/Target titles/)).toHaveValue("Head of Design\nDesign Director");
    type(/Min salary/, "180000");
    click("Continue");

    expect(screen.getByText(/Step 6 of 8/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Title/)).toHaveValue("Design Director");
    expect(screen.getByLabelText(/^Items/)).toHaveValue("Design systems");
    expect(screen.getByLabelText("Rule 1")).toHaveValue("No em dashes");
    type(/^Title/, "Head of Design");
    click("Continue");

    expect(screen.getByLabelText("Company")).toHaveValue("Analytical Co");
    click("Add bullet");
    type("Bullet 1", "Built the design system.");
    click("Add education");
    type("Institution", "University of London");
    click("Continue");

    expect(checklistRow("Target titles")).toHaveTextContent("2 titles");
    expect(checklistRow("Pay floor")).toHaveTextContent("$180,000/yr");
    expect(checklistRow("Location")).toHaveTextContent("London");
    expect(checklistRow("Headline and summary")).toHaveTextContent("No summary yet");
    expect(checklistRow("Work history")).toHaveTextContent("1 role");
    expect(screen.queryByText(/Add an AI key any time/)).not.toBeInTheDocument();
    click("Go to tracker");

    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    const config = lastCall(fetchMock, "PUT", "/api/config");
    expect(config.ai).toEqual({ provider: "openai", model: "gpt-4o", base_url: null });
    expect(config.candidate.name).toBe("Ada Lovelace");
    expect(config.preferences.locations.hub_city).toBe("London");
    const saved = lastCall(fetchMock, "PUT", "/api/profile");
    expect(saved).toMatchObject({ name: "Ada Lovelace", title: "Head of Design", writing_rules: ["No em dashes"] });
    expect(saved.experience[0].bullets).toEqual(["Built the design system."]);
    expect(saved.education[0].institution).toBe("University of London");
  });

  // I — Interface: what the user typed is never overwritten by the resume
  it("keeps details the user already typed", async () => {
    mockApi({
      "GET /api/ai-key": ok(SAVED_KEY),
      "GET /api/profile": ok({}),
      "POST /api/profile/import": ok(imported),
    });
    render(<OnboardingWizard onComplete={vi.fn()} />);
    await screen.findByText(/A key is saved/);
    click("Continue");
    click("Skip for now");
    type(/First name/, "Augusta");
    click("Back");

    type("Or paste the text", "resume");
    click("Read my resume");
    await screen.findByRole("status");
    click("Continue");

    expect(screen.getByLabelText(/First name/)).toHaveValue("Augusta");
    expect(screen.getByLabelText("Email")).toHaveValue("ada@example.com");
  });

  // B — Boundary: an older saved profile fills the profile step, and empty rows never get saved
  it("starts from a saved profile and drops rows left empty", async () => {
    const fetchMock = mockApi({
      "GET /api/ai-key": ok(SAVED_KEY),
      "GET /api/profile": ok({ strengths: ["Research"], summary: "Leads teams." }),
      "PUT /api/config": ok(),
      "PUT /api/profile": ok(),
    });
    const onComplete = vi.fn();
    render(<OnboardingWizard onComplete={onComplete} />);
    await screen.findByText(/A key is saved/);
    click("Continue");
    click("Skip for now");
    type(/First name/, "Grace");
    type("Last name", "Hopper");
    for (let i = 0; i < 3; i++) click("Continue");

    expect(screen.getByLabelText(/^Items/)).toHaveValue("Research");
    expect(screen.getByLabelText(/Profile summary/)).toHaveValue("Leads teams.");
    click("Add rule");
    click("Continue");
    click("Add role");
    click("Continue");
    expect(checklistRow("Work history")).toHaveTextContent("No roles yet");
    click("Go to tracker");

    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    const saved = lastCall(fetchMock, "PUT", "/api/profile");
    expect(saved).toMatchObject({ name: "Grace Hopper", strengthGroups: [{ label: "Strengths", items: ["Research"] }] });
    expect(saved.experience).toEqual([]);
    expect(saved.writing_rules).toEqual([]);
  });

  // I — Interface: running setup again starts from the saved settings and keeps the ones it doesn't show
  it("starts a second run from the saved config and keeps the other settings", async () => {
    const savedConfig = {
      candidate: { name: "Ada Lovelace", email: "ada@example.com" },
      preferences: { titles: ["Head of Design"], salary: { min_fte: 180000 }, hide_passed: true, locations: { hub_city: "St. Louis" } },
      scraping: { schedule: "0 9 * * 1" },
      ai: { provider: "ollama", model: "llama3.1", base_url: "http://localhost:11434/v1" },
      export: { font: "Georgia" },
    };
    const fetchMock = mockApi({
      "GET /api/ai-key": ok(SAVED_KEY),
      "GET /api/config": ok(savedConfig),
      "GET /api/profile": ok({ name: "Ada Lovelace" }),
      "PUT /api/config": ok(),
      "PUT /api/profile": ok(),
    });
    const onComplete = vi.fn();
    render(<OnboardingWizard onComplete={onComplete} onCancel={vi.fn()} />);
    expect(await screen.findByText(/You use Ollama/)).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "AI provider" })).not.toBeInTheDocument();
    click("Continue");
    click("Skip for now");

    expect(screen.getByLabelText(/First name/)).toHaveValue("Ada");
    click("Continue");
    expect(screen.getByLabelText("City")).toHaveValue("St. Louis");
    click("Continue");
    expect(screen.getByLabelText(/Target titles/)).toHaveValue("Head of Design");
    expect(screen.getByLabelText(/Min salary/)).toHaveValue(180000);
    for (let i = 0; i < 3; i++) click("Continue");
    click("Go to tracker");

    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    const config = lastCall(fetchMock, "PUT", "/api/config");
    expect(config).toMatchObject({ scraping: savedConfig.scraping, ai: savedConfig.ai, export: savedConfig.export });
    expect(config.preferences.hide_passed).toBe(true);
  });

  // I — Interface: a first setup can't be closed; a setup run again by hand can
  it("can be closed only when run again by hand", async () => {
    mockApi({ "GET /api/ai-key": ok(SAVED_KEY), "GET /api/config": ok({}), "GET /api/profile": ok({}) });
    const onCancel = vi.fn();
    const { unmount } = render(<OnboardingWizard onComplete={vi.fn()} />);
    await screen.findByText(/A key is saved/);
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
    unmount();

    render(<OnboardingWizard onComplete={vi.fn()} onCancel={onCancel} />);
    await screen.findByText(/A key is saved/);
    click("Close");
    await waitFor(() => expect(onCancel).toHaveBeenCalled());
  });

  // E — Exceptions: a failed read says why and leaves the step skippable
  it("shows why a resume couldn't be read", async () => {
    mockApi({
      "GET /api/ai-key": ok({ configured: true, source: "env", storable: false }),
      "GET /api/profile": ok({}),
      "POST /api/profile/import": () => ({ status: 400, body: { error: "No text was found in that file." } }),
    });
    render(<OnboardingWizard onComplete={vi.fn()} />);
    await screen.findByText(/comes from/);
    expect(screen.queryByRole("radiogroup", { name: "AI provider" })).not.toBeInTheDocument();
    click("Continue");

    type("Or paste the text", "x");
    click("Read my resume");

    expect(await screen.findByRole("alert")).toHaveTextContent("No text was found");
    expect(screen.getByRole("button", { name: "Skip for now" })).toBeInTheDocument();
  });

  // E — Exceptions: a failed save keeps the wizard open
  it("stays open when saving fails", async () => {
    const { toast } = await import("sonner");
    mockApi({
      "GET /api/ai-key": ok(SAVED_KEY),
      "GET /api/profile": () => ({ status: 500, body: {} }),
      "PUT /api/config": () => ({ status: 500, body: { error: "disk full" } }),
    });
    const onComplete = vi.fn();
    render(<OnboardingWizard onComplete={onComplete} />);
    await screen.findByText(/A key is saved/);
    click("Continue");
    click("Skip for now");
    type(/First name/, "Ada");
    for (let i = 0; i < 5; i++) click("Continue");
    click("Go to tracker");

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Setup failed/)));
    expect(onComplete).not.toHaveBeenCalled();
  });
});
