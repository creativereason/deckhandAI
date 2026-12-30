import { Check, Minus } from "lucide-react";
import { Notice } from "@/components/settings/SettingsSection";
import { Badge } from "@/components/ui/badge";
import { AiBadge, BotBadge } from "@/components/ai-page/badges";
import { cn } from "@/lib/utils";

const YES = "Yes";
const NO = "No";
const NOT_NEEDED = "Not needed with bots";
const USES_KEY = "Uses your AI key";

// Only what works today belongs in this table.
const STAGES = [
  { step: "Find openings", detail: "Searches for your target titles", bots: "Yes, with Indeed or other sources", deckhand: "Web search", need: NOT_NEEDED },
  { step: "Catch duplicates", detail: "Checks your whole board, passed jobs too", bots: "Asks Deckhand", deckhand: YES, need: NOT_NEEDED },
  { step: "Summarize", detail: "What the company does and what you'd own", bots: YES, deckhand: YES, need: NOT_NEEDED },
  { step: "Score the fit", detail: "Against your titles, pay floor and location", bots: "Can, if you allow it", deckhand: YES, need: USES_KEY },
  { step: "Research the company", detail: "Stage, size and news", bots: "Adds it to the job's notes", deckhand: NO, need: NOT_NEEDED },
  { step: "Tailor resume and cover letter", detail: "Exports Word files", bots: NO, deckhand: YES, need: USES_KEY },
  { step: "Prep for interviews", detail: "Talks through one job with you", bots: "In the bot's own app", deckhand: "In Ask Deckhand", need: USES_KEY },
  { step: "Read your resume", detail: "Fills in your profile during setup", bots: NO, deckhand: YES, need: USES_KEY },
];

function Answer({ value }: { value: string }) {
  const Icon = value === NO ? Minus : Check;
  return (
    <span className={cn("flex items-center gap-2", value === NO && "text-muted-foreground")}>
      <Icon className={cn("size-4 shrink-0", value !== NO && "text-success")} aria-hidden />{value}
    </span>
  );
}

const cell = "border-b border-border px-4 py-3 group-last:border-b-0";

function Row({ step, detail, bots, deckhand, need }: (typeof STAGES)[number]) {
  return (
    <tr className="group">
      <th scope="row" className={cn(cell, "text-left font-normal")}><span className="block font-medium">{step}</span><span className="text-xs text-muted-foreground">{detail}</span></th>
      <td className={cell}><Answer value={bots} /></td>
      <td className={cell}><Answer value={deckhand} /></td>
      <td className={cell}><span className={need === USES_KEY ? "font-medium" : "text-muted-foreground"}>{need}</span></td>
    </tr>
  );
}

const HEADINGS = [<span key="step" className="text-xs font-normal text-muted-foreground">Step</span>, <BotBadge key="bots" />, <Badge key="deckhand" variant="outline">Deckhand</Badge>, <AiBadge key="ai" />];

export default function WhoDoesWhat() {
  return (
    <>
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">Who does what</h2>
        <p className="text-sm text-muted-foreground">What your own bots can take on, and what needs an AI key in Deckhand.</p>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full min-w-2xl border-separate border-spacing-0 text-sm">
          <thead><tr className="text-left">{HEADINGS.map((h, i) => <th key={i} scope="col" className="border-b border-border px-4 py-3">{h}</th>)}</tr></thead>
          <tbody>{STAGES.map((s) => <Row {...s} key={s.step} />)}</tbody>
        </table>
      </div>
      <Notice title="Do you still need an AI key in Deckhand?">
        <p>Not for finding, tracking or removing duplicates. You need one for scoring, resumes, cover letters and Ask Deckhand. A bot can score too, if you allow it.</p>
      </Notice>
    </>
  );
}
