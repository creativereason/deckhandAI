// Every route a person can ask refuses with 403 before anything is spent when its feature is off.
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as chat } from "@/app/api/chat/route";
import { POST as findCompany } from "@/app/api/contacts/company/find/route";
import { POST as findPeople } from "@/app/api/contacts/find/route";
import { POST as contactDraft } from "@/app/api/contacts/draft/route";
import { POST as evaluate } from "@/app/api/evaluate-job/route";
import { POST as generate } from "@/app/api/generate/route";
import { POST as jobSearch } from "@/app/api/job-search/route";
import { POST as profileImport } from "@/app/api/profile/import/route";
import { POST as scoreFit } from "@/app/api/score-fit/route";
import { POST as summarizePending } from "@/app/api/jobs/summarize-pending/route";
import { GET as summarizeReady, POST as summarize } from "@/app/api/summarize-job/route";
import { POST as tailor } from "@/app/api/tailor-resume/route";
import { offMessage } from "@/lib/ai-feature-names";
import type { SwitchableFeature } from "@/lib/ai-features";
import { readDataFile } from "@/lib/data-store";
import { fetchJobDetails } from "@/lib/job-fetcher";
import { runJobSearchStep } from "@/lib/job-search";
import { fetchGenerate, streamGenerate } from "@/lib/model";
import { scorePendingJob } from "@/lib/score";
import { startUsageRun } from "@/lib/usage-recorder";
import { searchWeb } from "@/lib/web-search";

vi.mock("@/lib/auth", () => ({ getSession: vi.fn().mockResolvedValue({ authenticated: true }) }));
vi.mock("@/lib/data-store", () => ({ readDataFile: vi.fn(), writeDataFile: vi.fn() }));
vi.mock("@/lib/model", () => ({ fetchGenerate: vi.fn(), streamGenerate: vi.fn(), missingKeyMessage: "no key" }));
vi.mock("@/lib/job-fetcher", () => ({ fetchJobDetails: vi.fn() }));
vi.mock("@/lib/job-search", () => ({ runJobSearchStep: vi.fn(), jobSearchPlan: vi.fn(), JobSearchUnavailableError: class extends Error {} }));
vi.mock("@/lib/score", () => ({ scorePendingJob: vi.fn() }));
vi.mock("@/lib/usage-recorder", () => ({ startUsageRun: vi.fn(), recordUsage: vi.fn() }));
vi.mock("@/lib/web-search", () => ({ searchWeb: vi.fn() }));

const send = (body: unknown) => new NextRequest("http://localhost/api/x", { method: "POST", body: JSON.stringify(body) });
const job = { company: "Acme", role: "Designer" };

const CASES: [string, SwitchableFeature, () => Promise<Response>][] = [
  ["score-fit", "score", () => scoreFit(send(job))],
  ["summarize-job", "summary", () => summarize(send(job))],
  ["summarize waiting jobs", "summary", () => summarizePending(send({ asked: true }))],
  ["generate a letter", "cover-letter", () => generate(send(job))],
  ["find a company's LinkedIn page", "find-people", () => findCompany(send({ company: "Harborline" }))],
  ["find people at a company", "find-people", () => findPeople(send({ jobId: "j1" }))],
  ["draft a message to a contact", "contact-message", () => contactDraft(send({ jobId: "j1", person: { name: "Priya Raman" } }))],
  ["generate tailoring notes", "tailor-resume", () => generate(send({ ...job, type: "tailoring-notes" }))],
  ["tailor-resume", "tailor-resume", () => tailor(send(job))],
  ["evaluate-job", "evaluate-link", () => evaluate(send({ url: "https://example.com/job" }))],
  ["profile/import", "resume-import", () => profileImport(send({}))],
  ["chat", "chat", () => chat(send({ messages: [{ role: "user", content: "hi" }] }))],
  ["job-search", "find-jobs", () => jobSearch(send({ index: 0 }))],
];

beforeEach(() => {
  vi.clearAllMocks();
});

describe("a feature that is off", () => {
  it.each(CASES)("%s refuses before spending anything", async (_name, feature, call) => {
    vi.mocked(readDataFile).mockResolvedValue(JSON.stringify({ ai_features: { [feature]: "off" } }));

    const response = await call();

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: offMessage(feature) });
    for (const spend of [fetchGenerate, streamGenerate, scorePendingJob, runJobSearchStep, fetchJobDetails, startUsageRun, searchWeb]) {
      expect(spend).not.toHaveBeenCalled();
    }
  });

  it("hides the summary button", async () => {
    vi.mocked(readDataFile).mockResolvedValue(JSON.stringify({ ai_features: { summary: "off" } }));

    expect(await (await summarizeReady()).json()).toEqual({ configured: false });
  });
});
