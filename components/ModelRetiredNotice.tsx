"use client";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/settings/SettingsSection";
import { useCapabilities } from "@/components/use-capabilities";
import { useSwitchModel } from "@/components/use-switch-model";
import { retirementOf } from "@/lib/ai-models";
import { dateInWords, modelName, todayIso } from "@/lib/model-shutdown";

interface Props {
  /** What the failed action was, in words: "write this letter" reads "Switch and write this letter". */
  task: string;
  /** Runs the action again once the model is switched. */
  onSwitched?: () => void;
  today?: string;
}

/** Shown next to an AI action's error once the model in use has shut down (5B). Renders nothing otherwise. */
export default function ModelRetiredNotice({ task, onSwitched, today = todayIso() }: Props) {
  const capabilities = useCapabilities();
  const model = capabilities?.aiModel ?? "";
  const retirement = model ? retirementOf(model, today) : undefined;
  const { saving, failed, switchNow } = useSwitchModel(retirement?.use ?? "", onSwitched);

  if (!retirement?.retired) return null;

  const replacement = modelName(retirement.use);
  const fromEnv = capabilities?.aiModelFromEnv ?? false;

  return (
    <Notice tone="warning" title={`${modelName(model)} shut down on ${dateInWords(retirement.on, today)}`}>
      <p>
        {fromEnv
          ? `Deckhand can't ${task} until you change AI_MODEL to ${replacement}.`
          : `Deckhand can't ${task} until you switch. ${replacement} works with the key you already have.`}
      </p>
      <div className="flex flex-wrap gap-2 pt-2">
        {!fromEnv && <Button size="sm" onClick={switchNow} loading={saving}>{`Switch and ${task}`}</Button>}
        <Button variant="outline" size="sm" render={<Link href="/ai/setup" />}>{"AI & bots > Setup"}</Button>
      </div>
      {failed && <p role="alert" className="font-medium text-destructive">Could not switch the model. Try again.</p>}
    </Notice>
  );
}
