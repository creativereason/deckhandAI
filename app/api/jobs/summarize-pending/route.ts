import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { refuseIfOff } from "@/lib/ai-feature-gate";
import { parseBody } from "@/lib/parse-body";
import { summarizePendingJobs } from "@/lib/summarize-pending";

export const dynamic = "force-dynamic";
/** A run covers every waiting job in batches, so it can take a few minutes. */
export const maxDuration = 300;

/** Only a person pressing the button starts this, so the body must say so. */
const SummarizeBody = z.strictObject({ asked: z.literal(true) });

export async function POST(req: NextRequest) {
  const body = await parseBody(req, SummarizeBody);
  if ("response" in body) return body.response;

  const refusal = await refuseIfOff("summary");
  if (refusal) return refusal;

  return NextResponse.json(await summarizePendingJobs());
}
