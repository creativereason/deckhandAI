"use client";
import Link from "next/link";
import { Check } from "lucide-react";
import { currentModel } from "@/components/ai-page/current-model";
import { plural, usd } from "@/components/ai-page/money";
import PriceSources from "@/components/ai-page/PriceSources";
import { useJson } from "@/components/ai-page/use-json";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { Badge } from "@/components/ui/badge";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { PROVIDERS } from "@/lib/ai-providers";
import type { AiConfig } from "@/lib/config";
import type { ModelComparison, ModelCost } from "@/lib/usage-summary";

/** Cheapest first. A model that can't be compared goes last. */
const byCost = (a: ModelCost, b: ModelCost) => (a.costUsd ?? Infinity) - (b.costUsd ?? Infinity);

const providerName = (id: string) => (PROVIDERS.find((p) => p.value === id)?.label ?? id).replace(" (free tier available)", "");

function ModelRow({ cost, current, searched }: { cost: ModelCost; current: boolean; searched: boolean }) {
  return (
    <ListRow title={cost.label} selected={current} trailing={<span className="tabular-nums">{cost.costUsd === null ? "Can't compare" : usd(cost.costUsd)}</span>}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>{providerName(cost.provider)}</span>
        {current && <Badge variant="info"><Check aria-hidden />Current</Badge>}
        {cost.freeTier && <Badge variant="outline">Free tier</Badge>}
      </div>
      {searched && cost.webSearchCostUsd !== null && <p className="text-xs text-muted-foreground">Web search calls: {usd(cost.webSearchCostUsd)}</p>}
    </ListRow>
  );
}

function useCurrentModel(): string | null {
  const loaded = useJson<{ ai_effective?: AiConfig }>("/api/config");
  return loaded.state === "ready" ? currentModel(loaded.data.ai_effective).model : null;
}

function Caveats({ comparison }: { comparison: ModelComparison }) {
  return (
    <div className="flex flex-col gap-1 text-sm text-muted-foreground">
      <p>This is approximate, because models count tokens differently. A cheaper model may give weaker answers.</p>
      {comparison.webSearchCalls > 0 && <p>{plural(comparison.webSearchCalls, "request")} used Claude&apos;s web search. Other providers can&apos;t run those calls, so their cost is shown apart.</p>}
      {comparison.excludedCalls > 0 && <p>Left out: {plural(comparison.excludedCalls, "request")} with no token counts.</p>}
    </div>
  );
}

/** Compares only. The model is changed on the Setup tab. */
export default function ModelCompare({ comparison }: { comparison: ModelComparison }) {
  const current = useCurrentModel();
  if (comparison.calls + comparison.webSearchCalls === 0) return null;
  return (
    <SettingsSection title={`Your last ${comparison.days} days on each model`} actions={<Link href="/ai/setup" className="shrink-0 text-sm font-medium underline underline-offset-4">Change model</Link>}>
      <ListGroup aria-label="Models">
        {[...comparison.models].sort(byCost).map((cost) => (
          <ModelRow key={`${cost.provider}/${cost.model}`} cost={cost} current={cost.model === current} searched={comparison.webSearchCalls > 0} />
        ))}
      </ListGroup>
      <Caveats comparison={comparison} />
      <PriceSources sources={comparison.models.map((m) => ({ source: m.priceSource, checkedOn: m.priceCheckedOn }))} />
    </SettingsSection>
  );
}
