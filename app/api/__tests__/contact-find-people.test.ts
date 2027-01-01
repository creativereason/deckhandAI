// @vitest-environment node
import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/contacts/find/route";
import { refuseIfOff } from "@/lib/ai-feature-gate";
import { readConfig } from "@/lib/config-repository";
import { findPeople, FindPeopleError } from "@/lib/find-people";
import { getJob } from "@/lib/jobs-repository";

vi.mock("@/lib/ai-feature-gate", () => ({ refuseIfOff: vi.fn() }));
vi.mock("@/lib/config-repository", () => ({ readConfig: vi.fn(async () => ({})) }));
vi.mock("@/lib/jobs-repository", () => ({ getJob: vi.fn() }));
vi.mock("@/lib/find-people", async (original) => ({
  ...(await original<typeof import("@/lib/find-people")>()), findPeople: vi.fn(), findPeopleStatus: async () => ({ available: true, estimateUsd: 0.02 }),
}));

const find = (body: unknown) => POST(new NextRequest("http://localhost/api/contacts/find", { method: "POST", body: JSON.stringify(body) }));
const job = { company: "Harborline", role: "Design Director", notes: "Reports to the VP of Design." };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(refuseIfOff).mockResolvedValue(null);
  vi.mocked(getJob).mockResolvedValue({ section: "prospect", job } as never);
  vi.mocked(findPeople).mockResolvedValue({ people: [], costUsd: 0.02 });
});

describe("/api/contacts/find", () => {
  it.each([{}, { jobId: "" }, { jobId: "j1", company: "X" }, { jobId: "j1", site: "not a site" }, { jobId: "j1", near: 'x" site:evil.example' }, { jobId: "j1", near: "a".repeat(101) }])("refuses %j without searching", async (body) => {
    expect((await find(body)).status).toBe(400);
    expect(findPeople).not.toHaveBeenCalled();
  });
  it("searches for the saved job's company, and who its posting says it reports to", async () => {
    const response = await find({ jobId: "j1", site: "https://www.harborline.com/about" });
    expect(await response.json()).toEqual({ people: [], costUsd: 0.02 });
    expect(findPeople).toHaveBeenCalledWith({ company: "Harborline", role: "Design Director", reportsTo: ["VP of Design"], site: "harborline.com" }, {});
  });
  it("passes on where to look, and offers the place in Settings", async () => {
    await find({ jobId: "j1", near: " St. Louis, MO " });
    expect(findPeople).toHaveBeenCalledWith(expect.objectContaining({ near: "St. Louis, MO", site: null }), {});
    vi.mocked(readConfig).mockResolvedValueOnce({ preferences: { locations: { hub_city: "Round Rock", hub_state: "TX", hub_metro: "Austin, TX" } } });
    expect(await (await GET()).json()).toEqual({ available: true, estimateUsd: 0.02, home: "Austin, TX" });
  });
  it("answers 404 for a job that isn't there", async () => {
    vi.mocked(getJob).mockResolvedValue(undefined);
    expect((await find({ jobId: "gone" })).status).toBe(404);
  });
  it("spends nothing when Find people is off, and says why", async () => {
    vi.mocked(refuseIfOff).mockImplementation(async () => NextResponse.json({ error: "Find people is turned off." }, { status: 403 }));
    expect((await find({ jobId: "j1" })).status).toBe(403);
    expect(findPeople).not.toHaveBeenCalled();
    expect(await (await GET()).json()).toEqual({ available: false, reason: "Find people is turned off." });
  });
  it("explains a missing key, and keeps other failures' details out", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(findPeople).mockRejectedValueOnce(new FindPeopleError("Add a key"));
    const missing = await find({ jobId: "j1" });
    expect([missing.status, (await missing.json()).error]).toEqual([409, "Add a key"]);
    vi.mocked(findPeople).mockRejectedValueOnce(new Error("secret detail"));
    const failed = await find({ jobId: "j1" });
    expect(failed.status).toBe(502);
    expect((await failed.json()).error).not.toContain("secret");
  });
});
