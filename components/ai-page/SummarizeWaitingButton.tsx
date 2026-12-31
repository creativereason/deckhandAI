"use client";
import { useState } from "react";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { plural } from "@/components/ai-page/money";

interface SummaryRun {
  summarized: number;
  failed: number;
  unreadable: number;
}

async function runSummaries(): Promise<SummaryRun> {
  const res = await fetch("/api/jobs/summarize-pending", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ asked: true }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<SummaryRun> & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Summarizing failed. Try again.");
  return { summarized: data.summarized ?? 0, failed: data.failed ?? 0, unreadable: data.unreadable ?? 0 };
}

function tellResult({ summarized, failed, unreadable }: SummaryRun) {
  if (summarized > 0) toast.success(`Summarized ${plural(summarized, "job")}.`);
  if (failed > 0) toast.error(`Couldn't summarize ${plural(failed, "job")}. Check your AI setup.`);
  if (unreadable > 0) toast(`${plural(unreadable, "job")} had no description to read. Add notes, then try again.`);
}

/** Calls onDone after every attempt: a run that failed part way has still saved some summaries. */
export default function SummarizeWaitingButton({ count, onDone }: { count: number; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  async function summarize() {
    setBusy(true);
    try {
      tellResult(await runSummaries());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      onDone();
    }
  }
  return (
    <Button type="button" variant="ai" size="sm" onClick={summarize} loading={busy} className="self-start">
      <Sparkles aria-hidden />
      {`Summarize ${plural(count, "job")}`}
    </Button>
  );
}
