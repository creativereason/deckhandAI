import Link from "next/link";
import { Notice, SettingsSection } from "@/components/settings/SettingsSection";
import type { ActivityView } from "@/components/ai-page/bot-activity-view";
import type { WaitingWork } from "@/components/ai-page/bot-activity-types";
import { waitingText, workerText, WORK_LABELS } from "@/components/ai-page/bot-copy";
import SummarizeWaitingButton from "@/components/ai-page/SummarizeWaitingButton";

const CELL_LABEL = "text-xs text-muted-foreground @lg:sr-only";
const WORK_GRID = "@lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,2fr)] @lg:gap-6";

function WorkHeading() {
  return (
    <div data-testid="work-list-heading" aria-hidden="true" className={`hidden border-b border-border px-4 py-2 text-xs font-medium text-muted-foreground @lg:grid ${WORK_GRID}`}>
      <span>Work</span>
      <span>Waiting</span>
      <span>Who does it</span>
    </div>
  );
}

/** Only the summary row offers the button: scoring has its own on the Inbox. */
const canSummarize = (work: WaitingWork) => work.kind === "summary" && work.waiting > 0 && work.worker !== "off";

function WorkRow({ work, onWorkDone }: { work: WaitingWork; onWorkDone: () => void }) {
  return (
    <li className={`grid gap-2 border-b border-border px-4 py-3 text-sm last:border-b-0 @lg:items-center ${WORK_GRID}`}>
      <span className="font-medium">{WORK_LABELS[work.kind]}</span>
      <span className="flex flex-col items-start gap-2">
        <span className="flex flex-col"><span className={CELL_LABEL}>Waiting</span><span>{waitingText(work.waiting)}</span></span>
        {canSummarize(work) && <SummarizeWaitingButton count={work.waiting} onDone={onWorkDone} />}
      </span>
      <span className="flex min-w-0 flex-col text-muted-foreground"><span className={CELL_LABEL}>Who does it</span><span>{workerText(work)}</span></span>
    </li>
  );
}

function WorkTable({ work, onWorkDone }: { work: WaitingWork[]; onWorkDone: () => void }) {
  return (
    <SettingsSection title="Work waiting" description="Deckhand gives each job to one bot at a time, so two never do the same work.">
      <div className="flex flex-col rounded-lg border border-border">
        <WorkHeading />
        <ul className="flex flex-col">
          {work.map((item) => <WorkRow key={item.kind} work={item} onWorkDone={onWorkDone} />)}
        </ul>
      </div>
      <Link href="/ai/usage" className="self-start text-sm font-medium underline underline-offset-4">Change who does what</Link>
    </SettingsSection>
  );
}

/** Shows the waiting work only when it is known. Otherwise a short line, never a count. */
export default function BotWorkWaiting({ activity, onWorkDone }: { activity: ActivityView; onWorkDone: () => void }) {
  if (activity.state === "loading") return <p className="text-sm text-muted-foreground">Loading work waiting…</p>;
  if (activity.state === "unavailable") return <Notice>Work waiting isn&apos;t available right now.</Notice>;
  return <WorkTable work={activity.work} onWorkDone={onWorkDone} />;
}
