import { NextRequest, NextResponse } from "next/server";
import type { JobSection, PendingJob, ProspectJob } from "@/lib/jobs";
import { archiveJob, getJob, saveJob } from "@/lib/jobs-repository";
import { ambiguousJobResponse } from "@/lib/job-http";
import { parseBody } from "@/lib/parse-body";
import { DismissBody, ReviewBody } from "@/lib/request-schemas";

function approvedJob(pending: PendingJob, body: ReviewBody): ProspectJob {
  return {
    company: pending.company,
    role: pending.role,
    fit: body.fit ?? "good",
    salary: pending.salary ?? "",
    notes: body.notes ?? `Scraped ${pending.scrapeDate}`,
    url: pending.url,
    isNew: true,
    ...(body.scoreRationale ? { scoreRationale: body.scoreRationale } : {}),
  };
}

function rejectedJob(pending: PendingJob) {
  return {
    company: pending.company,
    role: pending.role,
    salary: "",
    notes: `Rejected from scrape queue ${pending.scrapeDate}`,
    url: pending.url,
  };
}

async function review(req: NextRequest) {
  const body = await parseBody(req, ReviewBody);
  if ("response" in body) return body.response;
  const { id, company, role, action } = body.value;
  const ref = { id, section: "pending" as const, company, role };
  const found = await getJob(ref);
  if (found?.section !== "pending") return NextResponse.json({ error: "Pending job not found" }, { status: 404 });

  const pending = found.job as unknown as PendingJob;
  const approved = action === "approve";
  const section: JobSection = !approved ? "passed" : pending.scrapeGroup === "local" ? "local" : "prospect";
  const job = approved ? approvedJob(pending, body.value) : rejectedJob(pending);

  await saveJob(ref, { section, job: job as unknown as Record<string, unknown> });
  return NextResponse.json({ ok: true, action, section: pending.scrapeGroup });
}

async function dismiss(req: NextRequest) {
  const body = await parseBody(req, DismissBody);
  if ("response" in body) return body.response;
  const { id, company, role } = body.value;
  const archived = await archiveJob({ id, section: "pending", company, role });
  // Dismissing what is already gone succeeds, but a job that has left the inbox is a stale request.
  if (!archived && id && (await getJob({ id }))) return NextResponse.json({ error: "Pending job not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

/** Answers a name that several inbox jobs share with a 409; anything else still throws. */
async function refusingAmbiguity(handler: (req: NextRequest) => Promise<NextResponse>, req: NextRequest) {
  try {
    return await handler(req);
  } catch (err) {
    const response = ambiguousJobResponse(err);
    if (response) return response;
    throw err;
  }
}

export const POST = (req: NextRequest) => refusingAmbiguity(review, req);
export const DELETE = (req: NextRequest) => refusingAmbiguity(dismiss, req);
