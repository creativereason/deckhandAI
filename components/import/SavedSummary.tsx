import { Notice } from "@/components/settings/SettingsSection";
import type { SaveOutcome } from "@/lib/import-client";

const plural = (n: number) => `${n} ${n === 1 ? "job" : "jobs"}`;

/** What saved and what didn't, by name. */
export default function SavedSummary({ outcome }: { outcome: SaveOutcome }) {
  const of = (kind: string) => outcome.jobs.filter((j) => j.outcome === kind);
  const saved = of("saved");
  const skipped = of("skipped");
  const failed = of("failed");
  return (
    <div role="status" className="flex flex-col gap-3 text-sm">
      {outcome.answers === "saved" && <p>Your answers were saved.</p>}
      {outcome.answers === "failed" && <Notice tone="warning">Your answers didn&apos;t all save. Try again.</Notice>}
      {saved.length > 0 && <p>{plural(saved.length)} added to your Inbox.</p>}
      {skipped.length > 0 && <p>Skipped because {skipped.length === 1 ? "it's" : "they're"} already tracked: {skipped.map((j) => `${j.company}, ${j.role}`).join("; ")}.</p>}
      {failed.length > 0 && <Notice tone="warning">Didn&apos;t save: {failed.map((j) => `${j.company}, ${j.role}`).join("; ")}.</Notice>}
    </div>
  );
}
