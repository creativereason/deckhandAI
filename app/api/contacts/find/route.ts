// Find people at a job's company, when the person asks. Nothing found is saved here.
import { messageFor } from "@/lib/demo-limit";
import { NextRequest, NextResponse } from "next/server";
import { refuseIfOff } from "@/lib/ai-feature-gate";
import { readConfig } from "@/lib/config-repository";
import { FindPeopleBody } from "@/lib/contact-schemas";
import { companySite, findPeople, FindPeopleError, findPeopleStatus } from "@/lib/find-people";
import type { PeopleQuestion } from "@/lib/find-people-text";
import { getJob } from "@/lib/jobs-repository";
import { homePlace } from "@/lib/near-place";
import { parseBody } from "@/lib/parse-body";
import { postingPeople } from "@/lib/posting-people";

export const dynamic = "force-dynamic";
// A provider's own web search can take most of a minute.
export const maxDuration = 120;

const NOT_A_SITE = "That doesn't look like a company website. Try something like harborline.com.";
const FAILED = "The search didn't work. Try again, or use the LinkedIn searches below.";

export async function GET() {
  const refusal = await refuseIfOff("find-people");
  if (refusal) return NextResponse.json({ available: false, reason: ((await refusal.json()) as { error: string }).error });
  const config = await readConfig();
  const status = await findPeopleStatus(config);
  return NextResponse.json(status.available ? { ...status, home: homePlace(config.preferences?.locations) } : status);
}

const textOf = (value: unknown) => (typeof value === "string" ? value : "");

async function questionFor(jobId: string, { site, near }: Pick<PeopleQuestion, "site" | "near">): Promise<PeopleQuestion | null> {
  const found = await getJob({ id: jobId });
  if (!found) return null;
  const job = found.job as unknown as Record<string, unknown>;
  const [company, role, notes] = [job.company, job.role, job.notes].map(textOf);
  return { company, role, reportsTo: postingPeople({ company, role, notes }).reportsTo, site, ...(near && { near }) };
}

function failure(err: unknown): NextResponse {
  if (err instanceof FindPeopleError) return NextResponse.json({ error: err.message }, { status: 409 });
  console.warn(`Find people failed: ${err instanceof Error ? err.message : String(err)}`);
  return NextResponse.json({ error: messageFor(err, FAILED) }, { status: 502 });
}

export async function POST(req: NextRequest) {
  const body = await parseBody(req, FindPeopleBody);
  if ("response" in body) return body.response;
  const site = body.value.site ? companySite(body.value.site) : null;
  if (body.value.site && !site) return NextResponse.json({ error: NOT_A_SITE }, { status: 400 });
  const refusal = await refuseIfOff("find-people");
  if (refusal) return refusal;
  try {
    const question = await questionFor(body.value.jobId, { site, near: body.value.near });
    if (!question) return NextResponse.json({ error: "Job not found" }, { status: 404 });
    return NextResponse.json(await findPeople(question, await readConfig()));
  } catch (err) {
    return failure(err);
  }
}
