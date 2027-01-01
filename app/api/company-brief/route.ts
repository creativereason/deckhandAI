// The company brief for a job's company. Researched only when the person asks, and for the signed-in
// person only (proxy.ts): there is no agent, MCP or chat route.
import { messageFor } from "@/lib/demo-limit";
import { NextRequest, NextResponse } from "next/server";
import { refuseIfOff } from "@/lib/ai-feature-gate";
import { CompanyBriefError, companyBriefStatus, researchCompany, type BriefInput } from "@/lib/company-brief";
import { BriefsNotSetUpError, companyBriefStore, type BriefRecord } from "@/lib/company-briefs-store";
import { isEmptyBrief, type BriefStatus } from "@/lib/company-brief-types";
import { readConfig } from "@/lib/config-repository";
import { CompanyBriefBody, CompanyName } from "@/lib/contact-schemas";
import { contactCompanyKey } from "@/lib/contacts";
import { getJob } from "@/lib/jobs-repository";
import { parseBody, parseValue } from "@/lib/parse-body";
import { companySite } from "@/lib/web-research";

export const dynamic = "force-dynamic";
// A provider's own web search can take most of a minute.
export const maxDuration = 120;

const NOT_A_SITE = "That doesn't look like a company website. Try something like harborline.com.";
const FAILED = "The research didn't work. Try again.";
const UNREADABLE = "Couldn't open the saved brief. Try again.";

/** Names the kind of failure only: its message can hold a company's name or the AI's answer. */
function logged(doing: string, err: unknown): void {
  console.warn(`Company brief: ${doing} failed (${err instanceof Error ? err.name : typeof err})`);
}

function failure(err: unknown, message = FAILED): NextResponse {
  if (err instanceof BriefsNotSetUpError) return NextResponse.json({ error: err.message, notSetUp: true }, { status: 503 });
  if (err instanceof CompanyBriefError) return NextResponse.json({ error: err.message }, { status: 409 });
  logged("request", err);
  return NextResponse.json({ error: messageFor(err, message) }, { status: 502 });
}

async function status(): Promise<BriefStatus> {
  const refusal = await refuseIfOff("company-brief");
  if (refusal) return { available: false, reason: ((await refusal.json()) as { error: string }).error };
  return companyBriefStatus(await readConfig());
}

export async function GET(req: NextRequest) {
  const company = parseValue(req.nextUrl.searchParams.get("company") ?? "", CompanyName);
  if ("response" in company) return company.response;
  try {
    const brief = await companyBriefStore().get(contactCompanyKey(company.value));
    return NextResponse.json({ brief, status: await status() });
  } catch (err) {
    return failure(err, UNREADABLE);
  }
}

const textOf = (value: unknown) => (typeof value === "string" ? value : "");

async function jobFor(jobId: string): Promise<Omit<BriefInput, "site"> | null> {
  const found = await getJob({ id: jobId });
  if (!found) return null;
  const job = found.job as unknown as Record<string, unknown>;
  return { company: textOf(job.company), role: textOf(job.role), jobUrl: textOf(job.url), summary: textOf(job.aiSummary) };
}

/** The research is paid for by now, so a failed save still hands it back. */
async function save(companyKey: string, record: BriefRecord): Promise<boolean> {
  try {
    await companyBriefStore().set(companyKey, record);
    return true;
  } catch (err) {
    logged("saving", err);
    return false;
  }
}

async function research(job: Omit<BriefInput, "site">, given: string | null) {
  const companyKey = contactCompanyKey(job.company);
  // Read before spending: a missing table stops here, and a refresh keeps the website chosen before.
  const saved = await companyBriefStore().get(companyKey);
  const { brief, site, costUsd } = await researchCompany({ ...job, site: given ?? (saved?.site || null) }, await readConfig());
  // An empty refresh says more about the search than the company, so the earlier brief stays.
  if (!given && saved && isEmptyBrief(brief)) return NextResponse.json({ brief: saved, costUsd, saved: true, foundNothing: true });
  const record = { site, brief, researchedAt: new Date().toISOString() };
  return NextResponse.json({ brief: record, costUsd, saved: await save(companyKey, record) });
}

export async function POST(req: NextRequest) {
  const body = await parseBody(req, CompanyBriefBody);
  if ("response" in body) return body.response;
  const site = body.value.site ? companySite(body.value.site) : null;
  if (body.value.site && !site) return NextResponse.json({ error: NOT_A_SITE }, { status: 400 });
  const refusal = await refuseIfOff("company-brief");
  if (refusal) return refusal;
  try {
    const job = await jobFor(body.value.jobId);
    return job ? await research(job, site) : NextResponse.json({ error: "Job not found" }, { status: 404 });
  } catch (err) {
    return failure(err);
  }
}
