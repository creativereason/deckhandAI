import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { refuseIfOff } from "@/lib/ai-feature-gate";
import { readConfig } from "@/lib/config-repository";
import { jobSearchPlan, JobSearchUnavailableError, runJobSearchStep } from "@/lib/job-search";
import { MAX_SEARCH_PASSES } from "@/lib/job-search-queries";

export const dynamic = "force-dynamic";
// One search per request. Claude's own web search can take most of a minute.
export const maxDuration = 120;

const StepBody = z.object({ index: z.number().int().min(0).max(MAX_SEARCH_PASSES - 1) });

// Session-only (proxy.ts). The searches this install would run and what pays for them; never a key.
export async function GET() {
  return NextResponse.json(await jobSearchPlan(await readConfig()));
}

/** Runs search number `index` and adds new jobs to the inbox. Spends the user's API credits. */
export async function POST(req: NextRequest) {
  const body = StepBody.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Send the number of the search to run." }, { status: 400 });
  const refusal = await refuseIfOff("find-jobs");
  if (refusal) return refusal;
  try {
    return NextResponse.json(await runJobSearchStep(body.data.index));
  } catch (err) {
    if (err instanceof JobSearchUnavailableError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("Job search failed:", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
