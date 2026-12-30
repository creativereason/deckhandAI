import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchJdText, scoreNewPendingJobs, scorePendingJob } from "@/lib/score";
import { readConfig } from "@/lib/config-repository";
import { hasAiKey } from "@/lib/ai-key";
import { fetchGenerate, missingKeyMessage } from "@/lib/model";
import type { PendingJob } from "@/lib/jobs";
import { safeFetchText, UnsafeUrlError } from "@/lib/safe-fetch";

vi.mock("@/lib/config-repository", () => ({ readConfig: vi.fn() }));
vi.mock("@/lib/safe-fetch", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/safe-fetch")>()),
  safeFetchText: vi.fn(),
}));
vi.mock("@/lib/ai-key", () => ({ hasAiKey: vi.fn() }));
vi.mock("@/lib/model", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/model")>()),
  fetchGenerate: vi.fn(),
}));

const job = { company: "Acme", role: "Head of Design" };
const page = (text: string, status = 200) => ({ ok: status < 300, status, text });

beforeEach(() => {
  vi.mocked(readConfig).mockReset().mockResolvedValue({ ai: { provider: "anthropic" } });
  vi.mocked(hasAiKey).mockReset().mockResolvedValue(true);
  vi.mocked(fetchGenerate).mockReset();
  vi.mocked(safeFetchText).mockReset();
});

describe("scorePendingJob", () => {
  // Z — Zero: no key and a hosted provider means no call, with the shared explanation
  it("explains a missing key without calling the provider", async () => {
    vi.mocked(hasAiKey).mockResolvedValue(false);
    await expect(scorePendingJob(job)).rejects.toThrow(missingKeyMessage);
    expect(fetchGenerate).not.toHaveBeenCalled();
  });

  // B — Boundary: Ollama needs no key
  it("scores with Ollama and no key", async () => {
    vi.mocked(hasAiKey).mockResolvedValue(false);
    vi.mocked(readConfig).mockResolvedValue({ ai: { provider: "ollama" } });
    vi.mocked(fetchGenerate).mockResolvedValue('{"fit":"strong","rationale":"Close match"}');
    expect(await scorePendingJob(job)).toEqual({ fit: "strong", rationale: "Close match" });
  });

  // O — One: fenced JSON is read
  it("reads a fenced JSON answer", async () => {
    vi.mocked(fetchGenerate).mockResolvedValue('```json\n{"fit":"weak","rationale":"Too junior"}\n```');
    expect(await scorePendingJob(job)).toEqual({ fit: "weak", rationale: "Too junior" });
  });

  // M — Many: JSON inside prose, an unknown fit and a missing rationale all settle to safe values
  it("finds JSON inside prose and falls back to a good fit", async () => {
    vi.mocked(fetchGenerate).mockResolvedValue('Here you go: {"fit":"amazing"} thanks');
    expect(await scorePendingJob(job)).toEqual({ fit: "good", rationale: "" });
  });

  // E — Exceptions
  it("fails on an answer with no JSON", async () => {
    vi.mocked(fetchGenerate).mockResolvedValue("no idea");
    await expect(scorePendingJob(job)).rejects.toThrow(/Could not parse score response/);
  });

  // I — Interface: the posting's text goes into the prompt when there is a URL
  it("fetches the posting when the job has a URL", async () => {
    vi.mocked(safeFetchText).mockResolvedValue(page("<p>Lead the design team</p>"));
    vi.mocked(fetchGenerate).mockResolvedValue('{"fit":"good","rationale":"ok"}');

    await scorePendingJob({ ...job, url: "https://acme.example/jobs/1" });

    const messages = vi.mocked(fetchGenerate).mock.calls[0][1];
    expect(messages.map((m) => m.content).join(" ")).toContain("Lead the design team");
  });
});

describe("fetchJdText", () => {
  it("strips markup and scripts", async () => {
    vi.mocked(safeFetchText).mockResolvedValue(page("<script>x()</script><style>p{}</style><h1>Role</h1>  <p>Details</p>"));
    expect(await fetchJdText("https://acme.example")).toBe("Role Details");
  });

  it("is empty for a failed page, a refused address or a network error", async () => {
    vi.mocked(safeFetchText).mockResolvedValue(page("gone", 404));
    expect(await fetchJdText("https://acme.example")).toBe("");
    vi.mocked(safeFetchText).mockRejectedValue(new UnsafeUrlError("That address is not on the public web"));
    expect(await fetchJdText("http://169.254.169.254/")).toBe("");
    vi.mocked(safeFetchText).mockRejectedValue(new Error("offline"));
    expect(await fetchJdText("https://acme.example")).toBe("");
  });
});

describe("scoreNewPendingJobs", () => {
  it("scores each job and leaves a failed one unscored", async () => {
    vi.mocked(fetchGenerate)
      .mockResolvedValueOnce('{"fit":"strong","rationale":"a"}')
      .mockResolvedValueOnce("nothing useful");
    const jobs = [{ ...job }, { ...job, company: "Beta" }] as PendingJob[];

    await scoreNewPendingJobs(jobs);

    expect(jobs[0]).toMatchObject({ fit: "strong", scoreRationale: "a" });
    expect(jobs[1].fit).toBeUndefined();
  });
});
