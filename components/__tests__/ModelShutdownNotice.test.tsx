import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import ModelShutdownNotice from "@/components/ModelShutdownNotice";

const config = { search_source: "brave", ai: { provider: "openai", model: "gpt-4o", base_url: null } };

function mockConfig(putStatus = 200) {
  const puts: Record<string, unknown>[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === "PUT") {
      puts.push(JSON.parse(String(init.body)));
      return new Response(putStatus === 200 ? "{}" : JSON.stringify({ error: "disk full" }), { status: putStatus });
    }
    return new Response(JSON.stringify(config));
  }));
  return puts;
}

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("ModelShutdownNotice", () => {
  // Z — Zero: a model with no recorded shutdown date shows no notice
  it("shows nothing when the model has no recorded date", () => {
    const { container } = render(<ModelShutdownNotice model="no-date-model" fromEnv={false} today="2026-12-30" />);
    expect(container).toBeEmptyDOMElement();
  });

  // O — One: before the date, the notice names the model, the date and the replacement
  it("says the model, the date in words and the replacement before the shutdown", () => {
    mockConfig();
    render(<ModelShutdownNotice model="gpt-4o" fromEnv={false} today="2026-12-30" />);
    expect(screen.getByText("Your AI model shuts down January 14, 2027.")).toBeInTheDocument();
    expect(screen.getByText(/Switch from gpt-4o to GPT-6 Luna/)).toBeInTheDocument();
  });

  // B — Boundary: once dismissed, it stays hidden until the last 7 days before the date
  it("does not come back for 7 days after it is dismissed", () => {
    mockConfig();
    const { rerender, container } = render(<ModelShutdownNotice model="gpt-4o" fromEnv={false} today="2026-12-30" />);
    fireEvent.click(screen.getByRole("button", { name: "Remind me later" }));
    expect(container).toBeEmptyDOMElement();

    rerender(<ModelShutdownNotice model="gpt-4o" fromEnv={false} today="2027-01-01" />);
    expect(container).toBeEmptyDOMElement();

    rerender(<ModelShutdownNotice model="gpt-4o" fromEnv={false} today="2027-01-08" />);
    expect(screen.getByText("Your AI model shuts down January 14.")).toBeInTheDocument();
  });

  // I — Interface: when the environment sets the model there is no switch button, and the text says AI_MODEL
  it("tells the person to change AI_MODEL and offers no switch button when the environment sets the model", () => {
    mockConfig();
    render(<ModelShutdownNotice model="gpt-4o" fromEnv today="2026-12-30" />);
    expect(screen.getByText(/AI_MODEL/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Switch model" })).not.toBeInTheDocument();
  });

  // O — One: switching saves the replacement and nothing else in the config
  it("saves only the ai.model field when Switch model is pressed", async () => {
    const puts = mockConfig();
    render(<ModelShutdownNotice model="gpt-4o" fromEnv={false} today="2026-12-30" />);
    fireEvent.click(screen.getByRole("button", { name: "Switch model" }));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toEqual({ search_source: "brave", ai: { provider: "openai", model: "gpt-6-luna", base_url: null } });
  });

  // E — Exceptions: a failed save says so and keeps the notice on screen
  it("shows an error when the save fails", async () => {
    mockConfig(500);
    render(<ModelShutdownNotice model="gpt-4o" fromEnv={false} today="2026-12-30" />);
    fireEvent.click(screen.getByRole("button", { name: "Switch model" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not switch the model");
    expect(screen.getByText("Your AI model shuts down January 14, 2027.")).toBeInTheDocument();
  });

  // B — Boundary: in the last week it can't be put off, so it doesn't offer to be
  it("has no Remind me later button in the last 7 days", () => {
    render(<ModelShutdownNotice model="gpt-4o" fromEnv={false} today="2027-01-08" />);
    expect(screen.queryByRole("button", { name: "Remind me later" })).not.toBeInTheDocument();
  });

  // B — Boundary: this is when AI features start failing, so the notice has to stay
  it("stays after the shutdown, even if it was dismissed, and says AI features won't work", () => {
    localStorage.setItem("model-shutdown-dismissed:gpt-4o", "2026-12-30");
    render(<ModelShutdownNotice model="gpt-4o" fromEnv={false} today="2027-02-01" />);
    expect(screen.getByText("Your AI model shut down January 14.")).toBeInTheDocument();
    expect(screen.getByText(/won't work until you switch from gpt-4o to GPT-6 Luna/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Switch model" })).toBeInTheDocument();
  });

  it("points to AI_MODEL after the shutdown when the environment sets the model", () => {
    render(<ModelShutdownNotice model="gpt-4o" fromEnv today="2027-02-01" />);
    expect(screen.getByText(/won't work until you change AI_MODEL to GPT-6 Luna/)).toBeInTheDocument();
  });
});
