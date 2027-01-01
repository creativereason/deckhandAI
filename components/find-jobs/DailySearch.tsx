"use client";
import { useEffect, useId, useState } from "react";
import { usd } from "@/components/ai-page/money";
import { Switch } from "@/components/ui/switch";
import type { DailySearchStatus } from "@/lib/daily-search-status";
import type { DailySearchRecord } from "@/lib/daily-search-store";

const API = "/api/job-search/daily";
const TITLE = "Search every weekday morning";
const DOCS = "https://github.com/creativereason/deckhandAI/blob/main/docs/scheduled-job-search.md";
const SAVE_FAILED = "Couldn't save. Try again.";

type Loaded = DailySearchStatus | "loading" | "failed";

async function readStatus(res: Response): Promise<DailySearchStatus> {
  const data = (await res.json().catch(() => ({}))) as DailySearchStatus & { error?: string };
  if (!res.ok) throw new Error(data.error ?? SAVE_FAILED);
  return data;
}

const putChoice = async (enabled: boolean) =>
  readStatus(await fetch(API, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled }) }));

/** Shows the choice at once, and puts the old one back if saving it fails. */
function useDailySearch() {
  const [status, setStatus] = useState<Loaded>("loading");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch(API, { cache: "no-store" }).then(readStatus).then(setStatus).catch(() => setStatus("failed"));
  }, []);
  async function save(before: DailySearchStatus, enabled: boolean) {
    setStatus({ ...before, enabled });
    setSaving(true);
    setError("");
    try {
      setStatus(await putChoice(enabled));
    } catch (err) {
      setStatus(before);
      setError(err instanceof Error ? err.message : SAVE_FAILED);
    } finally {
      setSaving(false);
    }
  }
  return { status, saving, error, save };
}

function costLine(monthlyUsd: number | null): string {
  if (monthlyUsd === null) return "Costs about the same as pressing Run each weekday.";
  if (monthlyUsd > 0 && monthlyUsd < 0.01) return "Under $0.01 a month at your current average.";
  return monthlyUsd === 0 ? "No charge at your current average." : `About ${usd(monthlyUsd)} a month at your current average.`;
}

const dayName = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const jobs = (n: number) => `${n} ${n === 1 ? "job" : "jobs"}`;

function lastRunLine({ day, finishedAt, ran, total, added, error }: DailySearchRecord): string {
  const date = dayName(day);
  if (!finishedAt) return [`${date}: the run hasn't finished.`, added ? `Added ${jobs(added)} so far.` : "", error].filter(Boolean).join(" ");
  if (ran === 0) return `${date}: didn't search. ${error}`.trim();
  const result = added ? `added ${jobs(added)}` : "no new jobs";
  const short = ran < total ? `Only ${ran} of ${total} searches fit. The next run starts with the rest.` : "";
  return [`Last ran ${date}: ${result}.`, short, error].filter(Boolean).join(" ");
}

function NotOffered() {
  return (
    <p className="border-t border-border pt-4 text-sm text-muted-foreground">
      Daily searches run on Vercel. Running Deckhand yourself? <a href={DOCS} target="_blank" rel="noreferrer" className="font-medium text-foreground underline underline-offset-4">See how to schedule it.</a>
    </p>
  );
}

type RowProps = { status: DailySearchStatus; ready: boolean; saving: boolean; error: string; onChange: (enabled: boolean) => void };

function Row({ status, ready, saving, error, onChange }: RowProps) {
  const id = useId();
  const why = status.reason ?? (!ready && !status.enabled ? "Set up searching above first." : "");
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-4 text-sm">
      <div className="flex items-center justify-between gap-4">
        <div>
          {/* The switch already carries this name; read from both, it would be said twice. */}
          <p aria-hidden className="font-medium">{TITLE}</p>
          <p id={id} className="text-muted-foreground">Around 7 am Eastern. {costLine(status.monthlyUsd)}</p>
        </div>
        <Switch label={TITLE} aria-describedby={id} checked={status.enabled} disabled={saving || !!why} onCheckedChange={onChange} />
      </div>
      {why && <p className="text-muted-foreground">{why}</p>}
      {status.last && <p className="text-muted-foreground">{lastRunLine(status.last)}</p>}
      {error && <p role="alert" className="font-medium text-destructive">{error}</p>}
    </div>
  );
}

/** The weekday morning search, under the run button. `ready`: searching from Deckhand is set up. */
export default function DailySearch({ ready }: { ready: boolean }) {
  const { status, saving, error, save } = useDailySearch();
  if (status === "loading") return null;
  if (status === "failed") return <p className="text-sm text-muted-foreground">Deckhand couldn&apos;t load the daily search setting. Reload the page to try again.</p>;
  if (typeof status.offered !== "boolean") return null;
  if (!status.offered) return <NotOffered />;
  return <Row status={status} ready={ready} saving={saving} error={error} onChange={(enabled) => void save(status, enabled)} />;
}
