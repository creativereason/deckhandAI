import { describe, expect, it, vi } from "vitest";
import { changeJob } from "@/lib/jobs-client";

const answers = (status: number, body: unknown) => vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body });

describe("changeJob", () => {
  // Z — Zero: an error with no readable body still says something
  it("reports the status when a failure carries no message", async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => { throw new Error("not json"); } });

    expect(await changeJob("PATCH", {}, fetchFn)).toEqual({ ok: false, message: "Request failed (500)" });
  });

  // O — One
  it("sends the body to /api/jobs and reports success", async () => {
    const fetchFn = answers(200, { ok: true });

    expect(await changeJob("DELETE", { id: "a" }, fetchFn)).toEqual({ ok: true });
    expect(fetchFn).toHaveBeenCalledWith("/api/jobs", expect.objectContaining({ method: "DELETE", body: '{"id":"a"}' }));
  });

  // E — Exception
  it("passes on the server's message", async () => {
    expect(await changeJob("PATCH", {}, answers(404, { error: "Job not found" }))).toEqual({ ok: false, message: "Job not found" });
  });

  it("reports a network failure instead of throwing", async () => {
    expect(await changeJob("PATCH", {}, vi.fn().mockRejectedValue(new Error("offline")))).toEqual({ ok: false, message: "offline" });
  });
});
