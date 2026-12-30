import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import ModelRetiredNotice from "@/components/ModelRetiredNotice";

function mockApi({ model = "gpt-4o", fromEnv = false }: { model?: string; fromEnv?: boolean }) {
  const puts: Record<string, unknown>[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/capabilities") return new Response(JSON.stringify({ scraping: { canScrape: true }, aiModel: model, aiModelFromEnv: fromEnv }));
    if (init?.method === "PUT") { puts.push(JSON.parse(String(init.body))); return new Response("{}"); }
    return new Response(JSON.stringify({ ai: { provider: "openai", model } }));
  }));
  return puts;
}

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("ModelRetiredNotice", () => {
  // O — One: after the shutdown date, the failed action explains why and offers the switch
  it("shows the shutdown message with a switch button once the model has shut down", async () => {
    mockApi({});
    render(<ModelRetiredNotice task="write this letter" today="2027-01-20" />);
    expect(await screen.findByText("gpt-4o shut down on January 14")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Switch and write this letter" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "AI & bots > Setup" })).toHaveAttribute("href", "/ai/setup");
  });

  // B — Boundary: before the date the message does not show, even though a date is recorded
  it("shows nothing before the shutdown date", async () => {
    mockApi({});
    const { container } = render(<ModelRetiredNotice task="write this letter" today="2026-12-30" />);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  // I — Interface: switching saves the replacement and then runs the action again
  it("saves the replacement model and calls onSwitched", async () => {
    const puts = mockApi({});
    const onSwitched = vi.fn();
    render(<ModelRetiredNotice task="write this letter" today="2027-01-20" onSwitched={onSwitched} />);
    fireEvent.click(await screen.findByRole("button", { name: "Switch and write this letter" }));
    await waitFor(() => expect(onSwitched).toHaveBeenCalled());
    expect(puts[0]).toEqual({ ai: { provider: "openai", model: "gpt-6-luna" } });
  });

  // E — Exceptions: a failed save shows an error and does not run the action
  it("shows an error and does not retry when the save fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/capabilities") return new Response(JSON.stringify({ scraping: { canScrape: true }, aiModel: "gpt-4o", aiModelFromEnv: false }));
      if (init?.method === "PUT") return new Response("{}", { status: 500 });
      return new Response(JSON.stringify({ ai: {} }));
    }));
    const onSwitched = vi.fn();
    render(<ModelRetiredNotice task="write this letter" today="2027-01-20" onSwitched={onSwitched} />);
    fireEvent.click(await screen.findByRole("button", { name: "Switch and write this letter" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not switch the model");
    expect(onSwitched).not.toHaveBeenCalled();
  });

  // I — Interface: when the environment sets the model, the text says AI_MODEL and there is no button
  it("tells the person to change AI_MODEL with no switch button when the environment sets the model", async () => {
    mockApi({ fromEnv: true });
    render(<ModelRetiredNotice task="write this letter" today="2027-01-20" />);
    expect(await screen.findByText(/AI_MODEL/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Switch/ })).not.toBeInTheDocument();
  });
});
