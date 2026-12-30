import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import OnboardingWizard from "@/components/OnboardingWizard";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
const routerPush = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: routerPush }) }));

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
      "GET /api/config": ok({}),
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
      "GET /api/config": ok({}),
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
    expect(config.ai).toEqual({ provider: "openai", model: "gpt-6-luna", base_url: null });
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
      "GET /api/config": ok({}),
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
      "GET /api/config": ok({}),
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
      preferences: { titles: ["Head of Design"], salary: { min_fte: 180000 }, hide_passed: true, locations: { hub_city: "Austin" } },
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
    expect(screen.getByLabelText("City")).toHaveValue("Austin");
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

  describe("first search offer", () => {
    const anthropicConfig = {
      candidate: { name: "Ada Lovelace" },
      preferences: { titles: ["Head of Design", "Design Director"], locations: { remote: true } },
      ai: { provider: "anthropic", model: "claude-sonnet-4-6" },
    };
    const toDoneStep = async (keyState: unknown, config: unknown, caps: unknown = { scraping: { canScrape: false }, braveSearch: false, agentApi: true }) => {
      mockApi({
        "GET /api/ai-key": ok(keyState),
        "GET /api/config": ok(config),
        "GET /api/profile": ok({ name: "Ada Lovelace" }),
        "GET /api/capabilities": ok(caps),
        "PUT /api/config": ok(),
        "PUT /api/profile": ok(),
      });
      const onComplete = vi.fn();
      render(<OnboardingWizard onComplete={onComplete} />);
      await screen.findByText(/Step 1 of 8/);
      click(/^(Continue|Skip for now)$/);
      click("Skip for now");
      expect(await screen.findByDisplayValue("Ada")).toBeInTheDocument();
      for (let i = 0; i < 5; i++) click("Continue");
      expect(screen.getByText(/Step 8 of 8/)).toBeInTheDocument();
      return onComplete;
    };

    // O — One: an Anthropic key gets the offer with its cost, and a yes opens Find jobs to run it
    it("asks before a first search and runs it only on a yes", async () => {
      routerPush.mockClear();
      const onComplete = await toDoneStep(SAVED_KEY, anthropicConfig);
      expect(await screen.findByText(/up to 6 web searches, which Anthropic bills at \$10 per 1,000 web searches/)).toBeInTheDocument();
      const box = screen.getByRole("checkbox", { name: "Run my first job search when I finish" });
      expect(box).not.toBeChecked();
      fireEvent.click(box);
      click("Go to tracker");
      await waitFor(() => expect(onComplete).toHaveBeenCalled());
      expect(routerPush).toHaveBeenCalledWith("/?view=inbox&tab=find&run=first");
    });

    // Z — Zero: left unticked, setup finishes without searching
    it("doesn't search when the box is left unticked", async () => {
      routerPush.mockClear();
      const onComplete = await toDoneStep(SAVED_KEY, anthropicConfig);
      await screen.findByRole("checkbox", { name: "Run my first job search when I finish" });
      click("Go to tracker");
      await waitFor(() => expect(onComplete).toHaveBeenCalled());
      expect(routerPush).not.toHaveBeenCalled();
    });

    // B — Boundary: Brave makes the offer for another provider
    it("offers a Brave search for other providers when Brave is set up", async () => {
      await toDoneStep(SAVED_KEY, { ...anthropicConfig, ai: { provider: "grok" } }, { scraping: { canScrape: false }, braveSearch: true, agentApi: true });
      expect(await screen.findByText(/runs 2 searches on Brave.*\$5 per 1,000/)).toBeInTheDocument();
    });

    // E — Exception: without a key there's no offer, only the pointer to Find jobs
    it("points to Find jobs instead when there's no key", async () => {
      await toDoneStep(NO_KEY, anthropicConfig);
      expect(screen.getByText(/open/, { selector: "p" })).toHaveTextContent("Find jobs");
      expect(screen.queryByRole("checkbox", { name: /first job search/ })).not.toBeInTheDocument();
    });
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
      "GET /api/config": ok({}),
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

  // O — One: with no AI key, another tool's answer fills the setup, and finishing keeps it
  it("imports from another AI tool without a key and keeps it when setup finishes", async () => {
    let config: Record<string, unknown> = {};
    let profile: Record<string, unknown> = {};
    const fetchMock = mockApi({
      "GET /api/ai-key": ok(NO_KEY),
      "GET /api/config": () => ({ status: 200, body: config }),
      "GET /api/profile": () => ({ status: 200, body: profile }),
      "PUT /api/config": (init) => { config = JSON.parse(String(init?.body)); return { status: 200, body: { ok: true } }; },
      "PUT /api/profile": (init) => { profile = JSON.parse(String(init?.body)); return { status: 200, body: { ok: true } }; },
    });
    const onComplete = vi.fn();
    render(<OnboardingWizard onComplete={onComplete} />);
    await screen.findByText(/Step 1 of 8/);
    click("Skip for now");
    fireEvent.click(screen.getByRole("tab", { name: "Other AI tools" }));
    type("Answer from ChatGPT", JSON.stringify({ titles: ["CTO"], minSalary: 200000, dealBreakers: ["Ad tech"], writingStyle: ["Plain"] }));
    click("Read 1 answer");
    fireEvent.click(await screen.findByRole("button", { name: "Save 4 answers" }));
    fireEvent.click(await screen.findByRole("button", { name: "Done" }));

    expect(await screen.findByText(/Step 2 of 8/)).toBeInTheDocument();
    click("Continue");
    type(/First name/, "Ada");
    click("Continue");
    click("Continue");
    expect(screen.getByLabelText(/Target titles/)).toHaveValue("CTO");
    expect(screen.getByLabelText(/Min salary/)).toHaveValue(200000);
    for (let i = 0; i < 3; i++) click("Continue");
    click("Go to tracker");

    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    expect(lastCall(fetchMock, "PUT", "/api/config").preferences).toMatchObject({ titles: ["CTO"], deal_breakers: ["Ad tech"], salary: { min_fte: 200000 } });
    expect(lastCall(fetchMock, "PUT", "/api/profile").writing_rules).toEqual(["Plain"]);
  });

  // E — Exceptions: a failed save keeps the wizard open
  it("stays open when saving fails", async () => {
    const { toast } = await import("sonner");
    mockApi({
      "GET /api/ai-key": ok(SAVED_KEY),
      "GET /api/config": ok({}),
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
  // Z — Zero: a config that can't be read can't be finished over, so the wizard can't save anything
  it("can't continue or finish when the saved settings can't be read", async () => {
    const fetchMock = mockApi({
      "GET /api/ai-key": ok(SAVED_KEY),
      "GET /api/config": () => ({ status: 503, body: { error: "Couldn't read your settings. Try again." } }),
      "GET /api/profile": ok({}),
      "PUT /api/config": ok(),
    });
    render(<OnboardingWizard onComplete={vi.fn()} />);

    expect(await screen.findByText("Couldn't read your settings. Try again.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PUT")).toBe(false);
  });

  // O — One: finishing keeps the saved settings the wizard doesn't show
  it("keeps saved settings the wizard doesn't show when it finishes", async () => {
    const saved = {
      candidate: { name: "Ada Lovelace", email: "ada@example.com", headline_note: "kept" },
      preferences: { titles: ["CTO"], deal_breakers: ["Ad tech"], unseen_pref: "kept" },
      ai: { provider: "anthropic", model: "claude-old", unseen_ai: "kept" },
      ai_features: { score: "bots" },
    };
    const fetchMock = mockApi({
      "GET /api/ai-key": ok(SAVED_KEY),
      "GET /api/config": ok(saved),
      "GET /api/profile": ok({}),
      "PUT /api/config": ok(),
      "PUT /api/profile": ok(),
    });
    const onComplete = vi.fn();
    render(<OnboardingWizard onComplete={onComplete} />);
    await screen.findByText(/A key is saved/);
    click("Continue");
    click("Skip for now");
    type(/First name/, "Ada");
    for (let i = 0; i < 5; i++) click("Continue");
    click("Go to tracker");

    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    const put = lastCall(fetchMock, "PUT", "/api/config");
    expect(put.candidate).toMatchObject({ name: "Ada Lovelace", headline_note: "kept" });
    expect(put.preferences).toMatchObject({ titles: ["CTO"], deal_breakers: ["Ad tech"], unseen_pref: "kept" });
    expect(put.ai).toMatchObject({ provider: "anthropic", unseen_ai: "kept" });
    expect(put.ai_features).toEqual({ score: "bots" });
  });
});
