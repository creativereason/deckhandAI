// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/jobs/import/route";
import { addJob, jobRepository } from "@/lib/jobs-repository";
import type { TrackedJob } from "@/lib/supabase-jobs";

vi.mock("@/lib/jobs-repository", () => ({ addJob: vi.fn(), jobRepository: vi.fn() }));

let tracked: TrackedJob[] = [];
const post = (body: unknown) => POST(new NextRequest("http://localhost/api/jobs/import", { method: "POST", body: JSON.stringify(body) }));
const job = (over: object = {}) => ({ company: "Acme", role: "Designer", url: "", salary: "", notes: "", ...over });
const known = (over: Partial<TrackedJob> = {}): TrackedJob => ({ id: "1", section: "passed", company: "Acme", role: "Designer", url: "", archived: false, ...over });
const outcomes = async (res: Response) => ((await res.json()) as { results: { outcome: string }[] }).results.map((r) => r.outcome);

beforeEach(() => {
  tracked = [];
  vi.mocked(jobRepository).mockReturnValue({ listForMatching: async () => tracked } as unknown as ReturnType<typeof jobRepository>);
  vi.mocked(addJob).mockReset().mockImplementation(async (section, added) => {
    tracked.push(known({ id: String(tracked.length + 1), section, ...(added as { company: string; role: string; url: string }) }));
    return "new";
  });
});

describe("POST /api/jobs/import", () => {
  // Z
  it.each([undefined, {}, { jobs: [] }])("refuses %j with a 400", async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(addJob).not.toHaveBeenCalled();
  });

  // O
  it("adds to pending only, with tracking codes removed", async () => {
    const res = await post({ jobs: [job({ url: "https://x.example/1?utm_source=a", status: "applied", date: "2026-11-18" })] });
    expect(await outcomes(res)).toEqual(["saved"]);
    expect(addJob).toHaveBeenCalledWith("pending", expect.objectContaining({ url: "https://x.example/1", status: "applied", date: "2026-11-18", scrapeGroup: "remote" }));
  });

  // M
  it("adds nothing twice when save is pressed twice at once", async () => {
    const body = { jobs: [job(), job({ company: "Beta" })] };
    const [first, second] = await Promise.all([post(body), post(body)]);
    expect([await outcomes(first), await outcomes(second)]).toEqual([["saved", "saved"], ["skipped", "skipped"]]);
    expect(addJob).toHaveBeenCalledTimes(2);
  });

  // B
  it("writes nothing on a preview and says where each match is", async () => {
    tracked = [known({ archived: true })];
    const res = await post({ preview: true, jobs: [job(), job({ company: "Beta" })] });
    const { results } = await res.json();
    expect(results[0].match).toMatchObject({ match: "same", section: "passed", archived: true });
    expect(results[1]).toMatchObject({ outcome: "new" });
    expect(addJob).not.toHaveBeenCalled();
  });

  it("adds a same or possible match only when the person asked, and only once", async () => {
    tracked = [known()];
    expect(await outcomes(await post({ jobs: [job({ addAnyway: true })] }))).toEqual(["skipped"]);

    tracked = [known({ archived: true })];
    expect(await outcomes(await post({ jobs: [job()] }))).toEqual(["skipped"]);
    expect(await outcomes(await post({ jobs: [job({ addAnyway: true })] }))).toEqual(["saved"]);
    expect(await outcomes(await post({ jobs: [job({ addAnyway: true })] }))).toEqual(["skipped"]);

    tracked = [known({ role: "Director of Design" })];
    expect(await outcomes(await post({ jobs: [job({ role: "Design Director" })] }))).toEqual(["skipped"]);
    expect(await outcomes(await post({ jobs: [job({ role: "Design Director", confirmed: true })] }))).toEqual(["saved"]);
  });

  it("keeps two jobs the person said are different", async () => {
    const res = await post({ jobs: [job(), job({ company: "Acme Inc." })] });
    expect(await outcomes(res)).toEqual(["saved", "saved"]);
  });

  // I
  it.each([{ section: "applied" }, { id: "x" }, { url: "javascript:alert(1)" }, { company: "  " }])("refuses a job with %j", async (bad) => {
    expect((await post({ jobs: [job(bad)] })).status).toBe(400);
  });

  // E
  it("says which saved and which did not", async () => {
    vi.mocked(addJob).mockRejectedValueOnce(new Error("secret database detail"));
    const res = await post({ jobs: [job(), job({ company: "Beta" })] });
    const { results } = await res.json();
    expect(results.map((r: { outcome: string }) => r.outcome).sort()).toEqual(["failed", "saved"]);
    expect(JSON.stringify(results)).not.toContain("secret");
  });

  it("reports a failed read without writing", async () => {
    vi.mocked(jobRepository).mockReturnValue({ listForMatching: async () => { throw new Error("down"); } } as unknown as ReturnType<typeof jobRepository>);
    expect((await post({ jobs: [job()] })).status).toBe(500);
    expect(addJob).not.toHaveBeenCalled();
  });
});
