import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { mayRunByItself, refuseIfOff } from "@/lib/ai-feature-gate";
import type { PendingJob } from "@/lib/jobs";
import { patchJobs, readJobs } from "@/lib/jobs-repository";
import { parseValue } from "@/lib/parse-body";
import { scoreNewPendingJobs } from "@/lib/score";
import { isUnscored } from "@/lib/score-state";

/** No field means the app called by itself. `asked` means a person pressed a button, for one job or all. */
const ScoreBody = z
  .strictObject({
    asked: z.boolean().optional(),
    job: z.strictObject({ id: z.string().optional(), company: z.string().min(1), role: z.string().min(1) }).optional(),
  })
  .refine((body) => body.asked || !body.job, { message: "Naming a job needs asked: true", path: ["asked"] });

type Target = NonNullable<z.infer<typeof ScoreBody>["job"]>;

const isTarget = (job: PendingJob, target: Target) =>
  target.id ? job.id === target.id : job.company === target.company && job.role === target.role;

async function unscoredJobs(target?: Target): Promise<PendingJob[]> {
  const pending = (await readJobs()).pending ?? [];
  return pending.filter((job) => isUnscored(job) && (!target || isTarget(job, target)));
}

/**
 * Writes back only the two scored fields: scoring is slow, and the job may be edited meanwhile.
 * A job that a bot or the person scored in that time keeps their score.
 */
async function saveScores(jobs: PendingJob[]): Promise<number> {
  const waiting = await unscoredJobs();
  const patches = jobs
    .filter((j) => j.scoreRationale && waiting.some((w) => isTarget(w, j)))
    .map((j) => ({
      target: { id: j.id, section: "pending" as const, company: j.company, role: j.role },
      updates: { fit: j.fit, scoreRationale: j.scoreRationale },
    }));
  if (patches.length > 0) await patchJobs(patches);
  return patches.length;
}

/** The answer to give instead of scoring, or null to go ahead. */
async function skip(asked: boolean): Promise<NextResponse | null> {
  if (asked) return refuseIfOff("score");
  return (await mayRunByItself("score")) ? null : NextResponse.json({ scored: 0 });
}

/** An empty body is the automatic call, so it is valid. Anything else must be JSON. */
async function readBody(req: NextRequest): Promise<unknown> {
  const text = await req.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export async function POST(req: NextRequest) {
  const body = parseValue(await readBody(req), ScoreBody);
  if ("response" in body) return body.response;

  const skipped = await skip(body.value.asked === true);
  if (skipped) return skipped;

  const unscored = await unscoredJobs(body.value.job);
  if (unscored.length === 0) return NextResponse.json({ scored: 0 });

  await scoreNewPendingJobs(unscored);
  const failed = unscored.filter((j) => !j.scoreRationale).length;
  return NextResponse.json({ scored: await saveScores(unscored), failed });
}
