import { beforeEach, describe, expect, it, vi } from "vitest";
import { summarizePendingJobs } from "@/lib/summarize-pending";
import { patchJobs, readJobs } from "@/lib/jobs-repository";
import { generateAiSummary } from "@/lib/job-summary-server";
import { fetchJdText } from "@/lib/score";
import type { JobsData, PendingJob } from "@/lib/jobs";

vi.mock("@/lib/jobs-repository", () => ({ readJobs: vi.fn(), patchJobs: vi.fn(), writeJobs: vi.fn() }));
vi.mock("@/lib/job-summary-server", () => ({ generateAiSummary: vi.fn() }));
vi.mock("@/lib/score", () => ({ fetchJdText: vi.fn(), scoreNewPendingJobs: vi.fn() }));

const pending = (role: string, extra: Partial<PendingJob> = {}): PendingJob => ({
  id: `id-${role}`, company: "Acme", role, url: "", salary: "", notes: "", scrapeGroup: "remote", scrapeDate: "2026-01-01", ...extra,
});
const board = (list: PendingJob[]): JobsData => ({ applied: [], prospect: [], local: [], staffing: [], passed: [], pending: list });
const LONG_TEXT = "Role details. ".repeat(20);

beforeEach(() => {
  vi.mocked(readJobs).mockReset();
  vi.mocked(patchJobs).mockReset().mockResolvedValue({ updated: 1, notFound: [], ambiguous: [] });
  vi.mocked(generateAiSummary).mockReset().mockResolvedValue("A short summary.");
  vi.mocked(fetchJdText).mockReset().mockResolvedValue(LONG_TEXT);
});

describe("summarizePendingJobs", () => {
  // Z — Zero
  it("returns zeros and writes nothing when the inbox is empty", async () => {
    vi.mocked(readJobs).mockResolvedValue(board([]));

    expect(await summarizePendingJobs()).toEqual({ summarized: 0, failed: 0, unreadable: 0 });
    expect(generateAiSummary).not.toHaveBeenCalled();
    expect(patchJobs).not.toHaveBeenCalled();
  });

  it("leaves alone a job that already has a summary", async () => {
    vi.mocked(readJobs).mockResolvedValue(board([pending("A", { notes: "Some notes", aiSummary: "Already done." })]));

    expect(await summarizePendingJobs()).toEqual({ summarized: 0, failed: 0, unreadable: 0 });
    expect(generateAiSummary).not.toHaveBeenCalled();
    expect(patchJobs).not.toHaveBeenCalled();
  });

  // O — One
  it("saves the summary with a patch that changes only aiSummary", async () => {
    vi.mocked(readJobs).mockResolvedValue(board([pending("A", { notes: "Design lead, remote" })]));

    expect(await summarizePendingJobs()).toEqual({ summarized: 1, failed: 0, unreadable: 0 });
    expect(patchJobs).toHaveBeenCalledWith([
      { target: { id: "id-A", section: "pending", company: "Acme", role: "A" }, updates: { aiSummary: "A short summary." } },
    ]);
  });

  it("gives the AI the notes when the job has them, and asks on the person's behalf", async () => {
    vi.mocked(readJobs).mockResolvedValue(board([pending("A", { notes: "Design lead, remote" })]));

    await summarizePendingJobs();

    expect(generateAiSummary).toHaveBeenCalledWith(expect.objectContaining({ company: "Acme", role: "A", notes: "Design lead, remote" }), { asked: true });
    expect(fetchJdText).not.toHaveBeenCalled();
  });

  it("reads the page text when the job has no notes", async () => {
    vi.mocked(readJobs).mockResolvedValue(board([pending("A", { url: "https://jobs.example.com/a" })]));

    await summarizePendingJobs();

    expect(fetchJdText).toHaveBeenCalledWith("https://jobs.example.com/a");
    expect(generateAiSummary).toHaveBeenCalledWith(expect.objectContaining({ jdText: LONG_TEXT }), { asked: true });
  });

  it("reads the page text when the stored job has no notes field at all", async () => {
    vi.mocked(readJobs).mockResolvedValue(board([pending("A", { notes: undefined, url: "https://jobs.example.com/a" })]));

    expect(await summarizePendingJobs()).toEqual({ summarized: 1, failed: 0, unreadable: 0 });
  });

  // B — Boundary: text too short to be a real description
  it("counts a job whose page is an empty shell as unreadable, with no AI call", async () => {
    vi.mocked(readJobs).mockResolvedValue(board([pending("A", { url: "https://jobs.example.com/a" })]));
    vi.mocked(fetchJdText).mockResolvedValue("Loading".repeat(10));

    expect(await summarizePendingJobs()).toEqual({ summarized: 0, failed: 0, unreadable: 1 });
    expect(generateAiSummary).not.toHaveBeenCalled();
    expect(patchJobs).not.toHaveBeenCalled();
  });

  it("counts a job with no notes and no link as unreadable, with no AI call", async () => {
    vi.mocked(readJobs).mockResolvedValue(board([pending("A")]));

    expect(await summarizePendingJobs()).toEqual({ summarized: 0, failed: 0, unreadable: 1 });
    expect(generateAiSummary).not.toHaveBeenCalled();
    expect(fetchJdText).not.toHaveBeenCalled();
  });

  // E — Exception
  it("counts an empty answer from the AI as failed and saves nothing for it", async () => {
    vi.mocked(readJobs).mockResolvedValue(board([pending("A", { notes: "Notes" })]));
    vi.mocked(generateAiSummary).mockResolvedValue("");

    expect(await summarizePendingJobs()).toEqual({ summarized: 0, failed: 1, unreadable: 0 });
    expect(patchJobs).not.toHaveBeenCalled();
  });

  it("counts one job that throws as failed and still summarizes the others", async () => {
    vi.mocked(readJobs).mockResolvedValue(board([pending("A", { notes: "a" }), pending("B", { notes: "b" })]));
    vi.mocked(generateAiSummary).mockImplementation(async (job) => {
      if (job.role === "A") throw new Error("provider down");
      return "Works.";
    });

    expect(await summarizePendingJobs()).toEqual({ summarized: 1, failed: 1, unreadable: 0 });
    expect(patchJobs).toHaveBeenCalledWith([expect.objectContaining({ target: expect.objectContaining({ role: "B" }) })]);
  });

  // M — Many: batches of three, each saved before the next starts
  it("saves each batch of three before starting the next", async () => {
    const events: string[] = [];
    vi.mocked(readJobs).mockResolvedValue(board(["A", "B", "C", "D"].map((r) => pending(r, { notes: "n" }))));
    vi.mocked(generateAiSummary).mockImplementation(async (job) => {
      events.push(`ai:${job.role}`);
      return "Done.";
    });
    vi.mocked(patchJobs).mockImplementation(async (patches) => {
      events.push(`save:${patches.length}`);
      return { updated: patches.length, notFound: [], ambiguous: [] };
    });

    expect(await summarizePendingJobs()).toEqual({ summarized: 4, failed: 0, unreadable: 0 });
    expect(events).toEqual(["ai:A", "ai:B", "ai:C", "save:3", "ai:D", "save:1"]);
  });

  // B — Boundary: someone else got there first
  it("keeps a summary that a bot saved while ours was being written", async () => {
    vi.mocked(readJobs)
      .mockResolvedValueOnce(board([pending("A", { notes: "n" })]))
      .mockResolvedValueOnce(board([pending("A", { notes: "n", aiSummary: "From a bot." })]));

    expect(await summarizePendingJobs()).toEqual({ summarized: 0, failed: 0, unreadable: 0 });
    expect(patchJobs).not.toHaveBeenCalled();
  });

  it("drops a job that left the inbox while it was being summarized", async () => {
    vi.mocked(readJobs)
      .mockResolvedValueOnce(board([pending("A", { notes: "n" })]))
      .mockResolvedValueOnce(board([]));

    expect(await summarizePendingJobs()).toEqual({ summarized: 0, failed: 0, unreadable: 0 });
    expect(patchJobs).not.toHaveBeenCalled();
  });
});
