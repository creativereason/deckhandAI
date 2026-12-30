import type { Choices } from "@/components/use-ai-choices";
import { usd } from "@/components/ai-page/money";
import { Select } from "@/components/ui/select";
import { FEATURE_LABELS } from "@/lib/ai-feature-names";
import { WORKER_CHOICES, workerFor, type AiFeatureChoices, type SwitchableFeature, type Worker } from "@/lib/ai-features";
import type { MonthlyEstimate } from "@/lib/usage-summary";

const WORKER_LABELS: Record<Worker, string> = { deckhand: "Deckhand's AI", ask: "Only when I ask", bots: "My bots", off: "Off" };

const row = "grid gap-2 rounded-md border border-border p-3 text-sm @md:grid-cols-[minmax(0,1fr)_7rem_11rem] @md:items-center @md:gap-3";

interface Props {
  choices: Choices;
  estimate: MonthlyEstimate | null;
  disabled: boolean;
  onChoose: (patch: AiFeatureChoices) => void;
}

/** The person's own average for one use, or nothing to say. */
function each(estimate: MonthlyEstimate | null, feature: SwitchableFeature): string {
  const average = estimate?.features.find((f) => f.feature === feature)?.avgCostPerRunUsd;
  return average === null || average === undefined ? "Not known yet" : `${usd(average)} each`;
}

export default function UsageFeatureList({ choices, estimate, disabled, onChoose }: Props) {
  return (
    <>
      <ul aria-label="Who does each feature" className="grid gap-2 @5xl:grid-cols-2">
        <li className={row}><span className="font-medium">Catch duplicates</span><span className="text-muted-foreground @md:text-right">Free</span><span className="text-muted-foreground">Deckhand, no AI</span></li>
        {(Object.keys(WORKER_CHOICES) as SwitchableFeature[]).map((feature) => (
          <li key={feature} className={row}>
            <span className="font-medium">{FEATURE_LABELS[feature]}</span>
            <span className="text-muted-foreground tabular-nums @md:text-right">{each(estimate, feature)}</span>
            <Select aria-label={`Who does: ${FEATURE_LABELS[feature]}`} value={workerFor(choices, feature)} disabled={disabled} onChange={(e) => onChoose({ [feature]: e.target.value as Worker })}>
              {WORKER_CHOICES[feature].map((worker) => <option key={worker} value={worker}>{WORKER_LABELS[worker]}</option>)}
            </Select>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">A job is only scored once. If one of your bots already scored it, Deckhand leaves it alone.</p>
    </>
  );
}
