import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import AppShell from "@/components/shell/AppShell";
import { JOBS_CHANGED_EVENT, useAssistant } from "@/components/shell/assistant-context";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));

const jobsWithPending = (n: number) => ({ ok: true, json: async () => ({ pending: Array.from({ length: n }, () => ({})) }) });

// The assistant test leaves the panel open in localStorage, which would hide the nav behind its dialog.
afterEach(() => { vi.unstubAllGlobals(); pathname = "/"; window.localStorage.clear(); });

describe("AppShell inbox badge", () => {
  // O — One: it shows how many jobs are waiting
  it("shows the pending count on the Inbox link", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jobsWithPending(3)));

    render(<AppShell><p>page</p></AppShell>);

    await waitFor(() => expect(screen.getAllByRole("link", { name: /inbox/i })[0]).toHaveTextContent("3"));
  });

  // B — Boundary: triaging a job announces a change, and the badge follows
  it("updates the count when jobs change, without a reload", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jobsWithPending(3)).mockResolvedValue(jobsWithPending(2));
    vi.stubGlobal("fetch", fetchMock);
    render(<AppShell><p>page</p></AppShell>);
    await waitFor(() => expect(screen.getAllByRole("link", { name: /inbox/i })[0]).toHaveTextContent("3"));

    act(() => { window.dispatchEvent(new Event(JOBS_CHANGED_EVENT)); });

    await waitFor(() => expect(screen.getAllByRole("link", { name: /inbox/i })[0]).toHaveTextContent("2"));
  });

  // Z — Zero: an empty inbox shows no badge
  it("shows no count when nothing is pending", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jobsWithPending(0)));

    render(<AppShell><p>page</p></AppShell>);

    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.getAllByRole("link", { name: /inbox/i })[0]).not.toHaveTextContent(/\d/);
  });
});

function Controls() {
  const assistant = useAssistant();
  return (
    <>
      <button onClick={() => assistant.ask("Should I pursue this?", { send: true })}>ask about job</button>
      <button onClick={() => assistant.ask()}>open empty</button>
      <button onClick={assistant.close}>close panel</button>
    </>
  );
}

describe("AppShell assistant", () => {
  // B — the bug: closing and reopening the panel re-sent the last question
  it("starts a fresh chat when the panel is reopened, instead of replaying the last question", async () => {
    const chatCalls = vi.fn();
    vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL) => {
      if (String(url) === "/api/chat") { chatCalls(); return { ok: true, body: new ReadableStream({ start(c) { c.close(); } }) }; }
      return jobsWithPending(0);
    }));
    render(<AppShell><Controls /></AppShell>);

    fireEvent.click(screen.getByText("ask about job"));
    await waitFor(() => expect(chatCalls).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByText("close panel"));
    fireEvent.click(screen.getByText("open empty"));

    await screen.findByPlaceholderText("Message…");
    await new Promise((r) => setTimeout(r, 100));
    expect(chatCalls).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Should I pursue this?")).not.toBeInTheDocument();
  });
});

const capabilities = (webSearch: boolean, canScrape = false) => ({ scraping: { canScrape }, braveSearch: false, webSearch, agentApi: true });

function stubApi(caps: ReturnType<typeof capabilities> | null) {
  vi.stubGlobal("fetch", vi.fn(async (url: RequestInfo | URL) => {
    if (String(url) === "/api/capabilities") return caps ? { ok: true, json: async () => caps } : { ok: false, json: async () => null };
    return jobsWithPending(0);
  }));
}

const findJobsLinks = () => screen.queryAllByRole("link", { name: "Find jobs" });

describe("AppShell Find jobs in the main nav", () => {
  // O — One: an install that can search the web gets Find jobs on the rail and the phone bar
  it("shows Find jobs on the rail and the bottom bar when the install can search the web", async () => {
    stubApi(capabilities(true));

    render(<AppShell><p>page</p></AppShell>);

    await waitFor(() => expect(findJobsLinks()).toHaveLength(2));
    findJobsLinks().forEach((link) => expect(link).toHaveAttribute("href", "/find-jobs"));
  });

  // M — Many: it sits right after Inbox, before Settings
  it("places Find jobs between Inbox and Settings", async () => {
    stubApi(capabilities(true));

    render(<AppShell><p>page</p></AppShell>);

    await waitFor(() => expect(findJobsLinks()).toHaveLength(2));
    const rail = screen.getAllByRole("navigation", { name: "Primary" })[0];
    const labels = Array.from(rail.querySelectorAll("a")).map((a) => a.textContent);
    expect(labels).toEqual(["Today", "Board", "Inbox", "Find jobs", "Settings"]);
  });

  // Z — Zero: a scrape-only install keeps the nav as it was
  it("hides Find jobs on an install that can only scrape", async () => {
    stubApi(capabilities(false, true));

    render(<AppShell><p>page</p></AppShell>);

    await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/capabilities"));
    await new Promise((r) => setTimeout(r, 0));
    expect(findJobsLinks()).toHaveLength(0);
  });

  // E — Exception: if capabilities can't load, the nav doesn't guess
  it("hides Find jobs when capabilities fail to load", async () => {
    stubApi(null);

    render(<AppShell><p>page</p></AppShell>);

    await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/capabilities"));
    await new Promise((r) => setTimeout(r, 0));
    expect(findJobsLinks()).toHaveLength(0);
  });

  // B — Boundary: on the Find jobs page the item is marked current
  it("marks Find jobs as the current page on /find-jobs", async () => {
    pathname = "/find-jobs";
    stubApi(capabilities(true));

    render(<AppShell><p>page</p></AppShell>);

    await waitFor(() => expect(findJobsLinks()).toHaveLength(2));
    findJobsLinks().forEach((link) => expect(link).toHaveAttribute("aria-current", "page"));
  });
});
