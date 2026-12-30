// Server-only: writes usage without holding up the AI call. A failed write is logged and dropped.
import { randomUUID } from "node:crypto";
import { after } from "next/server";
import type { AiFeature, UsageCall, UsageRecord } from "@/lib/usage";
import { usageStore } from "@/lib/usage-store";

/** The requests one action makes. Call `done` when there will be no more. */
export interface UsageRun {
  record(call: UsageCall): void;
  done(): void;
}

// after() keeps a serverless function running until the writes finish. Outside a request
// (tests, scripts) it throws, and the writes run anyway.
function keepAlive(work: Promise<unknown>): void {
  try {
    after(work);
  } catch {
    // no request to keep alive
  }
}

async function write(entry: UsageRecord): Promise<void> {
  try {
    await usageStore().record(entry);
  } catch (err) {
    console.warn(`AI usage wasn't recorded: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/** Start this while the request is still open: a streamed answer reports its usage at the end. */
export function startUsageRun(feature: AiFeature): UsageRun {
  const runId = randomUUID();
  const writes: Promise<void>[] = [];
  let finish = () => {};
  const finished = new Promise<void>((resolve) => { finish = resolve; });
  keepAlive(finished.then(() => Promise.all(writes)));
  return {
    record: (call) => { writes.push(write({ ...call, runId, feature })); },
    done: () => finish(),
  };
}

/** An action that made one request. */
export function recordUsage(feature: AiFeature, call: UsageCall): void {
  const run = startUsageRun(feature);
  run.record(call);
  run.done();
}
