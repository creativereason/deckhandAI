import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import DeletedJobsPage from "@/components/deleted/DeletedJobsPage";
import { JOBS_CHANGED_EVENT } from "@/components/shell/assistant-context";
import type { DeletedJob } from "@/lib/deleted-job-groups";

const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

// One time for all, so a tick of the clock between two jobs can't change their order.
const NOW = new Date().toISOString();
const job = (id: string, over: Partial<DeletedJob> = {}): DeletedJob => ({
  id, section: "prospect", company: `Company ${id}`, role: "Designer",
  deletedAt: NOW, deletedBy: { kind: "you" }, ...over,
});
const many = (n: number) => Array.from({ length: n }, (_, i) => job(`${i}`));
const reply = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

function mockApi(jobs: DeletedJob[], restore: () => Promise<Response> = () => reply({ restored: 1, skipped: 0 })) {
  const fetchMock = vi.fn((url: string, _init?: RequestInit) => (url.endsWith("/restore") ? restore() : reply({ available: true, jobs })));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
const sentIds = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.filter(([url]) => url.endsWith("/restore")).map(([, init]) => (JSON.parse(String(init?.body)) as { ids: string[] }).ids);
const search = (value: string) => fireEvent.change(screen.getByRole("searchbox"), { target: { value } });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("DeletedJobsPage", () => {
  // Z — Zero
  it("shows an empty state when nothing was deleted", async () => {
    mockApi([]);
    render(<DeletedJobsPage />);
    expect(await screen.findByText("No deleted jobs")).toBeInTheDocument();
    expect(screen.getByText("Jobs you or your bots delete show up here.")).toBeInTheDocument();
  });

  it("says this needs Supabase storage when it isn't available", async () => {
    vi.stubGlobal("fetch", vi.fn(() => reply({ available: false })));
    render(<DeletedJobsPage />);
    expect(await screen.findByText(/needs Supabase storage/)).toBeInTheDocument();
  });

  // O — One
  it("shows the job's company, role, badges and former section", async () => {
    mockApi([job("a", { fit: "strong", status: "screening", section: "applied" })]);
    render(<DeletedJobsPage />);
    expect(await screen.findByText("Company a")).toBeInTheDocument();
    for (const text of ["Designer", "Strong fit", "Screening", "Was in Applied", "1 job deleted today"]) expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Restore \d/ })).not.toBeInTheDocument();
  });

  // M — Many
  it("shows one group per deleter with its own name and line", async () => {
    mockApi([job("a"), job("b", { deletedBy: { kind: "named", name: "Duet" } }), job("c", { deletedBy: { kind: "unknown" } })]);
    render(<DeletedJobsPage />);
    expect(await screen.findByRole("heading", { name: "Duet" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "You" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Not recorded" })).toBeInTheDocument();
    expect(screen.getByText("1 job deleted today. Deckhand wasn't keeping track of who yet.")).toBeInTheDocument();
  });

  // B — Boundary: rows behind "Show N more" are part of the group
  it("restores the whole group, hidden rows included", async () => {
    const fetchMock = mockApi(many(7), () => reply({ restored: 7, skipped: 0 }));
    const changed = vi.fn();
    window.addEventListener(JOBS_CHANGED_EVENT, changed);
    render(<DeletedJobsPage />);
    expect(await screen.findByRole("button", { name: "Show 2 more" })).toBeInTheDocument();
    expect(screen.queryByText("Company 6")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Restore 7 jobs" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Restored 7 jobs."));
    expect(sentIds(fetchMock)[0]).toHaveLength(7);
    expect(changed).toHaveBeenCalled();
    await waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => url === "/api/jobs/deleted")).toHaveLength(2));
    window.removeEventListener(JOBS_CHANGED_EVENT, changed);
  });

  it("shows the remaining rows after Show more", async () => {
    mockApi(many(7));
    render(<DeletedJobsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Show 2 more" }));
    expect(screen.getByText("Company 6")).toBeInTheDocument();
  });

  it("restores one job by its own button", async () => {
    const fetchMock = mockApi([job("a"), job("b")]);
    render(<DeletedJobsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Restore Company b: Designer" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Restored 1 job."));
    expect(sentIds(fetchMock)).toEqual([["b"]]);
  });

  it("splits a group larger than 500 into requests the server accepts", async () => {
    const fetchMock = mockApi(many(501), () => reply({ restored: 1, skipped: 0 }));
    render(<DeletedJobsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Restore 501 jobs" }));
    await waitFor(() => expect(sentIds(fetchMock).map((ids) => ids.length)).toEqual([500, 1]));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Restored 2 jobs."));
  });

  it("limits the group button to the search matches", async () => {
    const fetchMock = mockApi([job("a", { company: "Acme" }), job("b", { company: "Acme Labs" }), job("c")]);
    render(<DeletedJobsPage />);
    await screen.findByText("Acme");
    search("acme");
    expect(screen.queryByText("Company c")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Restore 2 jobs" }));
    await waitFor(() => expect(sentIds(fetchMock)).toEqual([["a", "b"]]));
  });

  it("says when the search matches nothing", async () => {
    mockApi([job("a")]);
    render(<DeletedJobsPage />);
    await screen.findByText("Company a");
    search("zzz");
    expect(screen.getByText("No matching jobs")).toBeInTheDocument();
  });

  it("offers a link instead of Restore for a job already on the board", async () => {
    mockApi([
      job("a", { onBoard: { id: "live", section: "prospect", company: "Company a", role: "Designer" } }),
      job("b"),
      job("c", { onBoard: { section: "pending", company: "Company c", role: "Designer" } }),
    ]);
    render(<DeletedJobsPage />);
    expect(await screen.findByRole("link", { name: "Open the one on your board: Company a" })).toHaveAttribute("href", "/job?section=prospect&company=Company+a&role=Designer&id=live");
    expect(screen.getByRole("link", { name: "Open your Inbox: Company c" })).toHaveAttribute("href", "/?view=inbox");
    expect(screen.getByText("Already on your board")).toBeInTheDocument();
    expect(screen.getByText("Already in your Inbox")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Restore Company a: Designer" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Restore \d/ })).not.toBeInTheDocument();
  });

  // B — Boundary: every deleted job has a live copy, so nothing in the group can be restored
  it("shows no restore button at all when every job in a group is already on the board", async () => {
    const copies = ["a", "b", "c"].map((id) => job(id, { deletedBy: { kind: "unknown" }, onBoard: { id: `live-${id}`, section: "passed", company: `Company ${id}`, role: "Designer" } }));
    mockApi(copies);
    render(<DeletedJobsPage />);
    expect(await screen.findAllByText("Already on your board")).toHaveLength(3);
    expect(screen.getAllByRole("link", { name: /^Open the one on your board/ })).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /^Restore/ })).not.toBeInTheDocument();
  });

  it("disables every restore button while one is running", async () => {
    mockApi([job("a"), job("b")], () => new Promise<Response>(() => {}));
    render(<DeletedJobsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Restore Company a: Designer" }));
    for (const button of within(screen.getByRole("region", { name: "You" })).getAllByRole("button", { name: /^Restore/ })) expect(button).toBeDisabled();
  });

  it.each([
    [1, "1 job wasn't restored because it's already on your board."],
    [2, "2 jobs weren't restored because they're already on your board."],
  ])("says why %i skipped job(s) stayed deleted", async (skipped, message) => {
    mockApi([job("a")], () => reply({ restored: 0, skipped }));
    render(<DeletedJobsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Restore Company a: Designer" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(message));
    expect(toast.success).not.toHaveBeenCalled();
  });

  // E — Exception
  it("shows the server's message when restoring fails", async () => {
    mockApi([job("a")], () => reply({ error: "Couldn't restore. Try again." }, 500));
    render(<DeletedJobsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Restore Company a: Designer" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't restore. Try again."));
  });

  it("shows an error with Try again when the list can't be loaded, then recovers", async () => {
    const fetchMock = vi.fn().mockImplementationOnce(() => reply({}, 500)).mockImplementation(() => reply({ available: true, jobs: [job("a")] }));
    vi.stubGlobal("fetch", fetchMock);
    render(<DeletedJobsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Company a")).toBeInTheDocument();
  });
});
