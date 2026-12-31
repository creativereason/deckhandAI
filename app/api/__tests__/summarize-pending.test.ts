import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import { POST as route } from "@/app/api/jobs/summarize-pending/route";
import { refuseIfOff } from "@/lib/ai-feature-gate";
import { summarizePendingJobs } from "@/lib/summarize-pending";
import { readJobs } from "@/lib/jobs-repository";

vi.mock("@/lib/ai-feature-gate", () => ({ mayRunByItself: vi.fn(), refuseIfOff: vi.fn() }));
vi.mock("@/lib/summarize-pending", () => ({ summarizePendingJobs: vi.fn() }));
vi.mock("@/lib/jobs-repository", () => ({ readJobs: vi.fn(), patchJobs: vi.fn(), writeJobs: vi.fn() }));

const POST = (body?: unknown) =>
  route(new NextRequest("http://localhost/api/jobs/summarize-pending", { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) }));

beforeEach(() => {
  vi.mocked(refuseIfOff).mockReset().mockResolvedValue(null);
  vi.mocked(readJobs).mockReset();
  vi.mocked(summarizePendingJobs).mockReset().mockResolvedValue({ summarized: 2, failed: 0, unreadable: 1 });
});

describe("POST /api/jobs/summarize-pending", () => {
  // O — One: a pressed button runs the summaries and returns the counts
  it("returns the counts from the summary run", async () => {
    expect(await (await POST({ asked: true })).json()).toEqual({ summarized: 2, failed: 0, unreadable: 1 });
    expect(refuseIfOff).toHaveBeenCalledWith("summary");
    expect(summarizePendingJobs).toHaveBeenCalledTimes(1);
  });

  // B — Boundary: the feature is off, so nothing is read or spent
  it("refuses when summaries are off, before reading any job", async () => {
    vi.mocked(refuseIfOff).mockResolvedValue(NextResponse.json({ error: "off" }, { status: 403 }));

    expect((await POST({ asked: true })).status).toBe(403);
    expect(readJobs).not.toHaveBeenCalled();
    expect(summarizePendingJobs).not.toHaveBeenCalled();
  });

  // E — Exception: a bad or missing body is the caller's mistake
  it("rejects a missing or bad body with 400", async () => {
    for (const body of [undefined, {}, { asked: false }, { asked: "yes" }, { asked: true, extra: 1 }]) {
      expect((await POST(body)).status).toBe(400);
    }
    expect(summarizePendingJobs).not.toHaveBeenCalled();
  });
});
