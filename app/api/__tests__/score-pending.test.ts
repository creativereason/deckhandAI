import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import { POST as route } from "@/app/api/scrape/score-pending/route";
import { mayRunByItself, refuseIfOff } from "@/lib/ai-feature-gate";
import { patchJobs, readJobs } from "@/lib/jobs-repository";
import { scoreNewPendingJobs } from "@/lib/score";
import type { JobsData, PendingJob } from "@/lib/jobs";

vi.mock("@/lib/jobs-repository", () => ({ readJobs: vi.fn(), patchJobs: vi.fn(), writeJobs: vi.fn() }));
vi.mock("@/lib/ai-feature-gate", () => ({ mayRunByItself: vi.fn(), refuseIfOff: vi.fn() }));
vi.mock("@/lib/score", () => ({ scoreNewPendingJobs: vi.fn() }));

const pending = (role: string, extra: Partial<PendingJob> = {}): PendingJob => ({
  id: `id-${role}`, company: "Acme", role, url: "", salary: "", notes: "", scrapeGroup: "remote", scrapeDate: "2026-01-01", ...extra,
});
const board = (list: PendingJob[]): JobsData => ({ applied: [], prospect: [], local: [], staffing: [], passed: [], pending: list });

const POST = (body?: unknown) =>
  route(new NextRequest("http://localhost/api/scrape/score-pending", { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) }));

beforeEach(() => {
  vi.mocked(mayRunByItself).mockReset().mockResolvedValue(true);
  vi.mocked(refuseIfOff).mockReset().mockResolvedValue(null);
  vi.mocked(readJobs).mockReset();
  vi.mocked(patchJobs).mockReset();
  vi.mocked(patchJobs).mockResolvedValue({ updated: 0, notFound: [], ambiguous: [] });
  vi.mocked(scoreNewPendingJobs).mockReset();
});

describe("POST /api/scrape/score-pending", () => {
  // Z — Zero
  it("scores nothing and writes nothing when the inbox is empty", async () => {
    vi.mocked(readJobs).mockResolvedValue(board([]));

    expect(await (await POST()).json()).toEqual({ scored: 0 });
    expect(patchJobs).not.toHaveBeenCalled();
  });

  it("skips jobs that already have a rationale", async () => {
    vi.mocked(readJobs).mockResolvedValue(board([pending("A", { scoreRationale: "done" })]));

    expect(await (await POST()).json()).toEqual({ scored: 0 });
    expect(scoreNewPendingJobs).not.toHaveBeenCalled();
  });

  // M — Many / B — Boundary: only the fit and rationale of the scored jobs are written
  it("patches only fit and scoreRationale on the jobs that got scored", async () => {
    vi.mocked(readJobs).mockImplementation(async () => board([pending("A"), pending("B"), pending("C", { scoreRationale: "old" })]));
    vi.mocked(scoreNewPendingJobs).mockImplementation(async (jobs) => {
      jobs[0].fit = "strong"; jobs[0].scoreRationale = "good match";
      // jobs[1] fails to score and is left alone
    });

    const body = await (await POST()).json();

    expect(body).toEqual({ scored: 1, failed: 1 });
    expect(patchJobs).toHaveBeenCalledTimes(1);
    expect(patchJobs).toHaveBeenCalledWith([
      { target: { id: "id-A", section: "pending", company: "Acme", role: "A" }, updates: { fit: "strong", scoreRationale: "good match" } },
    ]);
  });

  // B — Boundary: a bot saved its score while ours was being worked out
  it("keeps a score saved by someone else in the meantime", async () => {
    vi.mocked(readJobs)
      .mockResolvedValueOnce(board([pending("A")]))
      .mockResolvedValueOnce(board([pending("A", { fit: "weak", scoreRationale: "from a bot" })]));
    vi.mocked(scoreNewPendingJobs).mockImplementation(async (jobs) => {
      jobs[0].fit = "strong"; jobs[0].scoreRationale = "good match";
    });

    expect(await (await POST()).json()).toEqual({ scored: 0, failed: 0 });
    expect(patchJobs).not.toHaveBeenCalled();
  });

  // E — Exception: nothing scored means nothing to write
  it("does not write when every scoring attempt failed", async () => {
    vi.mocked(readJobs).mockResolvedValue(board([pending("A")]));

    expect(await (await POST()).json()).toEqual({ scored: 0, failed: 1 });
    expect(patchJobs).not.toHaveBeenCalled();
  });
});

describe("who asked for the scoring", () => {
  it("does nothing on an automatic call when scoring doesn't run by itself", async () => {
    vi.mocked(mayRunByItself).mockResolvedValue(false);

    expect(await (await POST()).json()).toEqual({ scored: 0 });
    expect(readJobs).not.toHaveBeenCalled();
    expect(scoreNewPendingJobs).not.toHaveBeenCalled();
  });

  it("scores on a pressed button even when scoring waits to be asked", async () => {
    vi.mocked(mayRunByItself).mockResolvedValue(false);
    vi.mocked(readJobs).mockResolvedValue(board([pending("A")]));

    await POST({ asked: true });

    expect(scoreNewPendingJobs).toHaveBeenCalledTimes(1);
  });

  it("scores only the named job", async () => {
    vi.mocked(readJobs).mockResolvedValue(board([pending("A"), pending("B")]));

    await POST({ asked: true, job: { id: "id-B", company: "Acme", role: "B" } });

    expect(vi.mocked(scoreNewPendingJobs).mock.calls[0][0].map((j) => j.role)).toEqual(["B"]);
  });

  it("never rescores a job that already has a fit or a rationale", async () => {
    vi.mocked(readJobs).mockResolvedValue(board([pending("A", { fit: "weak" }), pending("B", { scoreRationale: "done" })]));

    expect(await (await POST({ asked: true })).json()).toEqual({ scored: 0 });
    expect(scoreNewPendingJobs).not.toHaveBeenCalled();
  });

  it("refuses a pressed button when scoring is off, before reading or scoring", async () => {
    vi.mocked(refuseIfOff).mockResolvedValue(NextResponse.json({ error: "off" }, { status: 403 }));

    expect((await POST({ asked: true })).status).toBe(403);
    expect(readJobs).not.toHaveBeenCalled();
    expect(scoreNewPendingJobs).not.toHaveBeenCalled();
  });

  it("rejects a bad body", async () => {
    for (const body of [{ asked: "yes" }, { job: { company: "Acme", role: "A" } }, { other: 1 }]) {
      expect((await POST(body)).status).toBe(400);
    }
    expect(scoreNewPendingJobs).not.toHaveBeenCalled();
  });
});
