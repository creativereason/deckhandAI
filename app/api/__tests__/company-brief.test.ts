// @vitest-environment node
import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/company-brief/route";
import { refuseIfOff } from "@/lib/ai-feature-gate";
import { CompanyBriefError, researchCompany } from "@/lib/company-brief";
import { BriefsNotSetUpError, companyBriefStore } from "@/lib/company-briefs-store";
import { DEMO_LIMIT_MESSAGE } from "@/lib/demo-limit";
import { getJob } from "@/lib/jobs-repository";

vi.mock("@/lib/ai-feature-gate", () => ({ refuseIfOff: vi.fn() }));
vi.mock("@/lib/config-repository", () => ({ readConfig: vi.fn(async () => ({})) }));
vi.mock("@/lib/jobs-repository", () => ({ getJob: vi.fn() }));
vi.mock("@/lib/company-brief", async (original) => ({
  ...(await original<typeof import("@/lib/company-brief")>()), researchCompany: vi.fn(), companyBriefStatus: async () => ({ available: true, estimateUsd: 0.04 }),
}));
vi.mock("@/lib/company-briefs-store", async (original) => ({ ...(await original<typeof import("@/lib/company-briefs-store")>()), companyBriefStore: vi.fn() }));

const store = { get: vi.fn(), set: vi.fn() };
const brief = { about: null, stage: null, size: null, layoffs: null, news: [], openRoles: null, careersUrl: null };
const post = (body: unknown) => POST(new NextRequest("http://localhost/api/company-brief", { method: "POST", body: JSON.stringify(body) }));
const get = (query = "?company=Harborline%2C%20Inc.") => GET(new NextRequest(`http://localhost/api/company-brief${query}`));
const job = { company: "Harborline, Inc.", role: "Design Director", url: "https://harborline.example/jobs/1" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(companyBriefStore).mockReturnValue(store);
  store.get.mockResolvedValue(null);
  store.set.mockResolvedValue(undefined);
  vi.mocked(refuseIfOff).mockResolvedValue(null);
  vi.mocked(getJob).mockResolvedValue({ section: "prospect", job } as never);
  vi.mocked(researchCompany).mockResolvedValue({ brief, site: "harborline.example", costUsd: 0.04 });
});

describe("GET /api/company-brief", () => {
  it("returns 400 when no company is given", async () => {
    expect((await get("")).status).toBe(400);
  });
  it("returns the saved brief for the company's key with the status", async () => {
    const saved = { brief, site: "", researchedAt: "2026-12-28T12:00:00.000Z" };
    store.get.mockResolvedValue(saved);
    expect(await (await get()).json()).toEqual({ brief: saved, status: { available: true, estimateUsd: 0.04 } });
    expect(store.get).toHaveBeenCalledWith("harborline");
  });
  it("returns the reason when company briefs are off", async () => {
    vi.mocked(refuseIfOff).mockImplementation(async () => NextResponse.json({ error: "Off." }, { status: 403 }));
    expect(await (await get()).json()).toEqual({ brief: null, status: { available: false, reason: "Off." } });
  });
  it("returns 503 when the table is missing", async () => {
    store.get.mockRejectedValue(new BriefsNotSetUpError());
    const response = await get();
    expect([response.status, (await response.json()).notSetUp]).toEqual([503, true]);
  });
});

describe("POST /api/company-brief", () => {
  it.each([{}, { jobId: "" }, { jobId: "j1", company: "X" }, { jobId: "j1", site: "not a site" }])("returns 400 without researching when the body is %j", async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(researchCompany).not.toHaveBeenCalled();
  });
  it("returns the brief after saving it under the company", async () => {
    const body = await (await post({ jobId: "j1" })).json();
    expect(body).toMatchObject({ brief: { brief, site: "harborline.example" }, costUsd: 0.04, saved: true });
    expect(researchCompany).toHaveBeenCalledWith({ company: job.company, role: job.role, jobUrl: job.url, summary: "", site: null }, {});
    expect(store.set).toHaveBeenCalledWith("harborline", body.brief);
  });
  it("researches the saved website again on a refresh, and the new one when given", async () => {
    store.get.mockResolvedValue({ brief, site: "old.example", researchedAt: "" });
    await post({ jobId: "j1" });
    await post({ jobId: "j1", site: "https://www.fernwood.example/about" });
    expect(vi.mocked(researchCompany).mock.calls.map(([input]) => input.site)).toEqual(["old.example", "fernwood.example"]);
  });
  it("returns the earlier brief and saves nothing when a refresh finds nothing", async () => {
    const earlier = { brief: { ...brief, size: { value: "240 people", sourceUrl: "https://harborline.example", sourceLabel: "harborline.example" } }, site: "", researchedAt: "2026-12-28T12:00:00.000Z" };
    store.get.mockResolvedValue(earlier);
    expect(await (await post({ jobId: "j1" })).json()).toEqual({ brief: earlier, costUsd: 0.04, saved: true, foundNothing: true });
    expect(store.set).not.toHaveBeenCalled();
  });
  it("replaces the earlier brief when another company is chosen, even if nothing is found", async () => {
    store.get.mockResolvedValue({ brief, site: "", researchedAt: "" });
    await post({ jobId: "j1", site: "fernwood.example" });
    expect(store.set).toHaveBeenCalledOnce();
  });
  it("returns the brief with saved false when saving fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    store.set.mockRejectedValue(new Error("disk"));
    const response = await post({ jobId: "j1" });
    expect([response.status, (await response.json()).saved]).toEqual([200, false]);
  });
  it("returns 404 when the job isn't there", async () => {
    vi.mocked(getJob).mockResolvedValue(undefined);
    expect((await post({ jobId: "gone" })).status).toBe(404);
  });
  it("spends nothing when company briefs are off", async () => {
    vi.mocked(refuseIfOff).mockResolvedValue(NextResponse.json({ error: "Off." }, { status: 403 }));
    expect((await post({ jobId: "j1" })).status).toBe(403);
    expect(researchCompany).not.toHaveBeenCalled();
  });
  it("spends nothing when the table is missing", async () => {
    store.get.mockRejectedValue(new BriefsNotSetUpError());
    expect((await post({ jobId: "j1" })).status).toBe(503);
    expect(researchCompany).not.toHaveBeenCalled();
  });
  it("says so when the demo's allowance is used up", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(researchCompany).mockRejectedValue(new Error(DEMO_LIMIT_MESSAGE));
    expect(await (await post({ jobId: "j1" })).json()).toEqual({ error: DEMO_LIMIT_MESSAGE });
  });
  it("returns 409 with the reason for a missing key, and 502 without details otherwise", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(researchCompany).mockRejectedValueOnce(new CompanyBriefError("Add a key"));
    const missing = await post({ jobId: "j1" });
    expect([missing.status, (await missing.json()).error]).toEqual([409, "Add a key"]);
    vi.mocked(researchCompany).mockRejectedValueOnce(new Error("secret Harborline answer"));
    const failed = await post({ jobId: "j1" });
    expect(failed.status).toBe(502);
    expect((await failed.json()).error).not.toContain("secret");
    expect(JSON.stringify(warn.mock.calls)).not.toContain("Harborline");
  });
});
