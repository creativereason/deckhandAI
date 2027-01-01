import { costText, plural } from "@/components/ai-page/money";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import type { AiFeature } from "@/lib/usage";
import type { FeatureTotals, MonthSummary } from "@/lib/usage-summary";

const FEATURE_NAMES: Record<AiFeature, string> = {
  score: "Fit scores",
  summary: "Job summaries",
  "find-jobs": "Find jobs",
  chat: "Ask Deckhand",
  "tailor-resume": "Tailored resumes",
  "cover-letter": "Cover letters",
  "evaluate-link": "Job link lookups",
  "resume-import": "Resume import",
  "contact-message": "Messages to contacts",
  "find-people": "Find people",
  "company-brief": "Company briefs",
  "key-check": "Key check",
};

const unpriced = (n: number) => `${plural(n, "request has", "requests have")} no known price`;

function FeatureRow({ totals }: { totals: FeatureTotals }) {
  const braveOnly = totals.calls === 0;
  return (
    <ListRow title={FEATURE_NAMES[totals.feature]} meta={plural(totals.runs, "run")} trailing={<span className="tabular-nums">{braveOnly ? "Brave only" : costText(totals.costUsd)}</span>}>
      {totals.unpricedCalls > 0 && <p className="text-xs text-muted-foreground">{unpriced(totals.unpricedCalls)}, so not all of it is counted.</p>}
    </ListRow>
  );
}

export default function UsageMonth({ month }: { month: MonthSummary }) {
  if (month.features.length === 0) {
    return (
      <SettingsSection title="This month">
        <p className="text-sm text-muted-foreground">Nothing used yet this month.</p>
      </SettingsSection>
    );
  }
  return (
    <SettingsSection title="This month" description="AI cost by feature. Brave searches are counted on their own.">
      <ListGroup aria-label="This month by feature">
        {month.features.map((totals) => <FeatureRow key={totals.feature} totals={totals} />)}
      </ListGroup>
      <p className="flex justify-between gap-4 text-sm font-semibold"><span>Total so far</span><span className="tabular-nums">{costText(month.costUsd)}</span></p>
      {month.unpricedCalls > 0 && <p className="text-sm text-muted-foreground">{unpriced(month.unpricedCalls)} and {month.unpricedCalls === 1 ? "isn't" : "aren't"} in the total. That doesn&apos;t mean free.</p>}
    </SettingsSection>
  );
}
