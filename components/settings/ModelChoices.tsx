"use client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/settings/SettingsSection";
import { catalogCheckedOn, cheapestModel, modelsFor, priceLabel, retirementOf, searchPriceLabel, type CatalogModel } from "@/lib/ai-models";
import { SEARCH_NAMES } from "@/lib/search-source";

interface Props {
  provider: string;
  model: string;
  onPick: (model: string) => void;
  /** The model comes from the environment, so it can't be changed here. */
  disabled?: boolean;
}

function RetirementNotice({ model }: { model: string }) {
  const retirement = retirementOf(model);
  if (!retirement) return null;
  return (
    <Notice tone="warning" title={retirement.retired ? "This model no longer works" : "This model is shutting down"}>
      <p>{model} {retirement.retired ? "was shut down" : "shuts down"} on {retirement.on}. Switch to {retirement.use}.</p>
    </Notice>
  );
}

function ModelRow({ entry, current, cheapest, disabled, onPick }: { entry: CatalogModel; current: boolean; cheapest: boolean; disabled: boolean; onPick: Props["onPick"] }) {
  return (
    <li className="flex items-start justify-between gap-3 rounded-md border border-border p-3">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">{entry.label}{cheapest && <Badge variant="success">Lowest price</Badge>}</p>
        <p className="text-xs text-muted-foreground">{priceLabel(entry)}. {entry.note}</p>
      </div>
      {current && <Badge variant="neutral">Selected</Badge>}
      {!current && !disabled && <Button size="sm" variant="outline" aria-label={`Use ${entry.label}`} onClick={() => onPick(entry.id)}>Use</Button>}
    </li>
  );
}

function SearchPrice({ provider }: { provider: string }) {
  const own = provider === "anthropic" || provider === "openai" || provider === "grok" ? provider : null;
  const text = own
    ? `Finding jobs also uses web search: ${SEARCH_NAMES[own].company}'s is ${searchPriceLabel(own)}, or with a Brave Search key you can choose Brave, ${searchPriceLabel("brave")}. Both use tokens to read the results.`
    : `Finding jobs also needs a Brave Search key: ${searchPriceLabel("brave")}, plus tokens to read the results.`;
  return <p className="text-xs text-muted-foreground">{text}</p>;
}

/** Models known to work with Deckhand for this provider, with prices, plus a warning when the chosen one is retiring. */
export default function ModelChoices({ provider, model, onPick, disabled = false }: Props) {
  const models = modelsFor(provider);
  if (models.length === 0) return null;
  const cheapest = cheapestModel(provider);
  return (
    <div className="flex flex-col gap-3">
      <RetirementNotice model={model} />
      <ul aria-label="Suggested models" className="grid gap-2 @3xl:grid-cols-2 @5xl:grid-cols-3">
        {models.map((m) => <ModelRow key={m.id} entry={m} current={m.id === model} cheapest={models.length > 1 && m.id === cheapest?.id} disabled={disabled} onPick={onPick} />)}
      </ul>
      <SearchPrice provider={provider} />
      <p className="text-xs text-muted-foreground">Prices checked {catalogCheckedOn}. Your provider&apos;s site has the current ones.</p>
    </div>
  );
}
