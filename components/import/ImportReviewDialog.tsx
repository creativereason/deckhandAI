"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal, ModalContent } from "@/components/ui/modal";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { JOBS_CHANGED_EVENT } from "@/components/shell/assistant-context";
import ImportReview from "@/components/import/ImportReview";
import SavedSummary from "@/components/import/SavedSummary";
import type { Answer } from "@/lib/import-answer";
import type { ImportChanges } from "@/lib/import-apply";
import { loadExisting, previewJobs, saveChoices, type Had, type SaveOutcome } from "@/lib/import-client";
import { mergeAnswers, type Existing, type Merged } from "@/lib/import-merge";
import { EMPTY_PICKS, selection, type BoardMatch, type Picks } from "@/lib/import-review";

interface Props {
  answers: Answer[];
  /** What the screen behind holds, when it has values that aren't saved yet. */
  current?: Existing;
  onBack: () => void;
  onDone: () => void;
  /** Called with what was added to the config and profile, so the screen behind can show it. */
  onSaved: (changes: ImportChanges) => void;
}

interface Loaded { merged: Merged; board: (BoardMatch | undefined)[]; had: Had }

function useComparison(answers: Answer[], current?: Existing) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  // Read once per opening: what the screen behind holds changes when this dialog saves.
  const start = useRef({ answers, current });

  useEffect(() => {
    async function load() {
      setError(undefined);
      try {
        const { existing, had } = await loadExisting(start.current.current);
        const merged = mergeAnswers(start.current.answers, existing);
        const board = await previewJobs(merged.jobs.flatMap((g) => g.parts));
        setLoaded({ merged, board, had });
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    }
    load();
  }, [attempt]);

  return { loaded, error, retry: () => setAttempt((n) => n + 1) };
}

function saveLabel(counts: { answers: number; roles: number; jobs: number }) {
  const parts = ([["answer", counts.answers], ["role", counts.roles], ["job", counts.jobs]] as const)
    .filter(([, n]) => n > 0)
    .map(([word, n]) => `${n} ${word}${n === 1 ? "" : "s"}`);
  if (!parts.length) return "Nothing to save";
  return `Save ${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0]}`;
}

export default function ImportReviewDialog({ answers, current, onBack, onDone, onSaved }: Props) {
  const { loaded, error, retry } = useComparison(answers, current);
  const [picks, setPicks] = useState<Picks>(EMPTY_PICKS);
  const [saving, setSaving] = useState(false);
  const [outcome, setOutcome] = useState<SaveOutcome | null>(null);
  const busy = useRef(false);
  const chosen = loaded && selection(loaded.merged, picks, loaded.board);
  const failed = !!outcome && (outcome.answers === "failed" || outcome.jobs.some((j) => j.outcome === "failed"));

  async function save() {
    // The ref stops a second press that arrives before the button has redrawn.
    if (busy.current || !chosen || !loaded) return;
    busy.current = true;
    setSaving(true);
    // A second try sends only the jobs that failed, so the ones that saved keep saying so.
    const again = chosen.jobs.filter((_, i) => !outcome || outcome.jobs[i]?.outcome === "failed");
    const sent = await saveChoices({ changes: chosen.changes, jobs: again, had: loaded.had });
    const retried = sent.jobs[Symbol.iterator]();
    const jobs = outcome ? outcome.jobs.map((j) => (j.outcome === "failed" ? retried.next().value ?? j : j)) : sent.jobs;
    const result = { answers: sent.answers, jobs };
    if (result.answers === "saved") onSaved(chosen.changes);
    if (result.jobs.some((j) => j.outcome === "saved")) window.dispatchEvent(new Event(JOBS_CHANGED_EVENT));
    setOutcome(result);
    setSaving(false);
    busy.current = false;
  }

  const counts = chosen && { answers: chosen.answers, roles: chosen.changes.roles.length, jobs: chosen.jobs.length };
  const label = counts ? saveLabel(counts) : "Save";
  const footer = outcome ? (
    <>
      {failed && <Button variant="outline" onClick={save} loading={saving}>Try again</Button>}
      <Button onClick={onDone}>Done</Button>
    </>
  ) : (
    <>
      <Button variant="ghost" className="mr-auto" onClick={onBack} disabled={saving}>Back</Button>
      <Button onClick={save} loading={saving} disabled={!counts || label === "Nothing to save"}>{label}</Button>
    </>
  );
  const combined = `We ${answers.length === 1 ? "read 1 answer" : `combined ${answers.length} answers`} and removed the repeats. Nothing is saved until you press Save.`;

  return (
    <Modal open onOpenChange={(open) => { if (!open && !saving) (outcome ? onDone : onBack)(); }}>
      <ModalContent size="lg" title={outcome ? (failed ? "Not everything saved" : "Saved") : "Check what we found"} description={outcome ? undefined : combined} footer={footer}>
        {outcome && <SavedSummary outcome={outcome} />}
        {!outcome && error && <ErrorState description={error} onRetry={retry} />}
        {!outcome && !error && !loaded && <LoadingState label="Comparing with what you have" />}
        {!outcome && loaded && chosen && <ImportReview merged={loaded.merged} chosen={chosen} picks={picks} change={setPicks} />}
      </ModalContent>
    </Modal>
  );
}
