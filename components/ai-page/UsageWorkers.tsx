"use client";
import { useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useAiChoices, type Choices } from "@/components/use-ai-choices";
import UsageFeatureList from "@/components/ai-page/UsageFeatureList";
import { matches, PRESETS, presetCost, presetDescription, type Preset } from "@/components/ai-page/usage-presets";
import { useJson } from "@/components/ai-page/use-json";
import { usd } from "@/components/ai-page/money";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioItem } from "@/components/ui/radio-group";
import type { AiFeatureChoices } from "@/lib/ai-features";
import type { AgentRecord } from "@/lib/agents";
import { saveAiFeatures } from "@/lib/config-client";
import type { MonthlyEstimate } from "@/lib/usage-summary";

/** true only when the list loaded, or says bots can't exist here. A failed load claims nothing. */
function useHasNoBots(): boolean {
  const loaded = useJson<{ agents: AgentRecord[] }>("/api/agents");
  if (loaded.state === "failed") return loaded.status === 409;
  return loaded.state === "ready" && !(loaded.data.agents ?? []).some((a) => a.revokedAt === null);
}

/** Shows the choice at once, and puts the old one back if saving it fails. */
function useSavedChoices() {
  const stored = useAiChoices();
  const [changed, setChanged] = useState<AiFeatureChoices>();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const choices: Choices | null = stored && { ...stored, ai_features: changed ?? stored.ai_features };

  async function save(patch: AiFeatureChoices) {
    const before = choices?.ai_features ?? {};
    setChanged({ ...before, ...patch });
    setSaving(true);
    setFailed(false);
    try {
      setChanged(await saveAiFeatures(patch));
    } catch {
      setChanged(before);
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }
  return { choices, save, saving, failed };
}

function presetLabel(preset: Preset, cost: number | null): string {
  if (cost === null) return preset.title;
  if (cost === 0) return `${preset.title}, no AI charge`;
  return `${preset.title}, ${cost < 0.01 ? usd(cost) : `about ${usd(cost)}`} a month`;
}

interface PresetsProps {
  choices: Choices;
  estimate: MonthlyEstimate | null;
  disabled: boolean;
  onChoose: (patch: AiFeatureChoices) => void;
}

function Presets({ choices, estimate, disabled, onChoose }: PresetsProps) {
  const noBots = useHasNoBots();
  const costs = PRESETS.map((preset) => presetCost(preset, choices, estimate));
  const current = PRESETS.find((preset) => matches(preset, choices))?.id ?? "";
  return (
    <>
      <RadioGroup aria-label="Who does the everyday work" value={current} disabled={disabled} onValueChange={(id) => onChoose(PRESETS.find((p) => p.id === id)!.choices)} className="grid gap-3 @2xl:grid-cols-2">
        {PRESETS.map((preset, i) => {
          const words = presetDescription(preset, choices.daily_search === true);
          return <RadioItem key={preset.id} value={preset.id} label={presetLabel(preset, costs[i])} description={preset.needsBot && noBots ? `${words} You have no bots yet.` : words} />;
        })}
      </RadioGroup>
      {noBots && <p className="text-sm text-muted-foreground">The two bot choices need a bot. <Link href="/ai/bots" className="font-medium text-foreground underline underline-offset-4">Add a bot</Link></p>}
      {costs.some((cost) => cost !== null) && <p className="text-xs text-muted-foreground">Monthly amounts are for Deckhand&apos;s AI at your recent pace, without Brave searches. Your bots&apos; plans are separate.</p>}
    </>
  );
}

export default function UsageWorkers({ estimate }: { estimate: MonthlyEstimate | null }) {
  const { choices, save, saving, failed } = useSavedChoices();
  const [open, setOpen] = useState(false);
  if (!choices) return null;
  return (
    <SettingsSection title="Who should do the everyday work?" description="Choose when Deckhand's AI is used. Anything turned off stays off.">
      <Presets choices={choices} estimate={estimate} disabled={saving} onChoose={save} />
      {failed && <p role="alert" className="text-sm font-medium text-destructive">Couldn&apos;t save your choice. Try again.</p>}
      <div><Button type="button" variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}><ChevronDown aria-hidden />Choose feature by feature</Button></div>
      {open && <UsageFeatureList choices={choices} estimate={estimate} disabled={saving} onChoose={save} />}
    </SettingsSection>
  );
}
