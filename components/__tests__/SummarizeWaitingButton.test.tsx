import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import SummarizeWaitingButton from "@/components/ai-page/SummarizeWaitingButton";

const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const reply = (body: unknown, ok = true) => Promise.resolve(new Response(JSON.stringify(body), { status: ok ? 200 : 500 }));

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(() => reply({ summarized: 2, failed: 0, unreadable: 0 })));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("SummarizeWaitingButton", () => {
  // O — One: the label names the count
  it("labels the button with the number of jobs waiting", () => {
    render(<SummarizeWaitingButton count={3} onDone={() => {}} />);
    expect(screen.getByRole("button", { name: "Summarize 3 jobs" })).toBeInTheDocument();
  });

  // B — Boundary: a single job uses the singular word
  it("uses the singular word for one job", () => {
    render(<SummarizeWaitingButton count={1} onDone={() => {}} />);
    expect(screen.getByRole("button", { name: "Summarize 1 job" })).toBeInTheDocument();
  });

  // O — One: a success says how many were saved, and the list is refreshed
  it("shows a success toast and calls onDone after saving summaries", async () => {
    const onDone = vi.fn();
    render(<SummarizeWaitingButton count={2} onDone={onDone} />);

    fireEvent.click(screen.getByRole("button", { name: "Summarize 2 jobs" }));

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(toast.success).toHaveBeenCalledWith("Summarized 2 jobs.");
    expect(fetch).toHaveBeenCalledWith("/api/jobs/summarize-pending", expect.objectContaining({ method: "POST" }));
  });

  // E — Exception: a failed request shows the server's message and still refreshes the list
  it("shows the server's message and calls onDone when the request fails", async () => {
    vi.stubGlobal("fetch", vi.fn(() => reply({ error: "AI is off" }, false)));
    const onDone = vi.fn();
    render(<SummarizeWaitingButton count={2} onDone={onDone} />);

    fireEvent.click(screen.getByRole("button", { name: "Summarize 2 jobs" }));

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(toast.error).toHaveBeenCalledWith("AI is off");
  });

  // E — Exception: some jobs failed and some were saved, so the list is refreshed too
  it("reports failed jobs and calls onDone after a partly failed run", async () => {
    vi.stubGlobal("fetch", vi.fn(() => reply({ summarized: 1, failed: 2, unreadable: 0 })));
    const onDone = vi.fn();
    render(<SummarizeWaitingButton count={3} onDone={onDone} />);

    fireEvent.click(screen.getByRole("button", { name: "Summarize 3 jobs" }));

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(toast.error).toHaveBeenCalledWith("Couldn't summarize 2 jobs. Check your AI setup.");
    expect(toast.success).toHaveBeenCalledWith("Summarized 1 job.");
  });

  it("explains jobs with no description to read", async () => {
    vi.stubGlobal("fetch", vi.fn(() => reply({ summarized: 0, failed: 0, unreadable: 1 })));
    render(<SummarizeWaitingButton count={1} onDone={() => {}} />);

    fireEvent.click(screen.getByRole("button", { name: "Summarize 1 job" }));

    await waitFor(() => expect(toast).toHaveBeenCalledWith("1 job had no description to read. Add notes, then try again."));
  });
});
