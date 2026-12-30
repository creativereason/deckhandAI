"use client";
import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSwitchModel } from "@/components/use-switch-model";
import { retirementOf, type Retirement } from "@/lib/ai-models";
import { canDismiss, dateInWords, modelName, readDismissed, rememberDismissed, todayIso } from "@/lib/model-shutdown";

interface Props {
  /** The model in use (an id). */
  model: string;
  /** True when AI_MODEL sets the model, so it can only be changed in the environment. */
  fromEnv: boolean;
  today?: string;
}

function headline({ on, retired }: Retirement, today: string): string {
  return `Your AI model ${retired ? "shut" : "shuts"} down ${dateInWords(on, today)}.`;
}

function advice({ use, retired }: Retirement, model: string, fromEnv: boolean): string {
  const [from, to] = [modelName(model), modelName(use)];
  if (retired) return `Scores, letters and Ask Deckhand won't work until you ${fromEnv ? `change AI_MODEL to ${to}` : `switch from ${from} to ${to}`}.`;
  if (fromEnv) return `This install sets the model with AI_MODEL. Change it there to ${to} to keep scores and letters working.`;
  return `Switch from ${from} to ${to} to keep scores and letters working.`;
}

/** Warns on every page that the model in use is shutting down, and stays once it has (5A). */
export default function ModelShutdownNotice({ model, fromEnv, today = todayIso() }: Props) {
  const [dismissed, setDismissed] = useState(false);
  const retirement = retirementOf(model, today);
  const { saving, failed, switchNow } = useSwitchModel(retirement?.use ?? "");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after mount
    setDismissed(readDismissed(model));
  }, [model]);

  if (!retirement) return null;
  const dismissible = canDismiss(retirement, today);
  if (dismissed && dismissible) return null;

  const dismiss = () => {
    rememberDismissed(model);
    setDismissed(true);
  };

  return (
    <div role="status" className="mb-6 flex flex-wrap items-center gap-3 rounded-md bg-warning-subtle p-3 text-sm text-warning-subtle-foreground">
      <AlertTriangle className="size-4 shrink-0" aria-hidden />
      <p className="flex-1">
        <span className="font-semibold">{headline(retirement, today)}</span>{" "}
        {advice(retirement, model, fromEnv)}
      </p>
      {!fromEnv && <Button size="sm" onClick={switchNow} loading={saving}>Switch model</Button>}
      {dismissible && <Button variant="ghost" size="sm" onClick={dismiss}>Remind me later</Button>}
      {failed && <p role="alert" className="w-full font-medium text-destructive">Could not switch the model. Try again.</p>}
    </div>
  );
}
