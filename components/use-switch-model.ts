"use client";
import { useState } from "react";
import { switchAiModel } from "@/lib/config-client";

/** Saves `replacement` as the AI model. `onSwitched` runs only after the save worked. */
export function useSwitchModel(replacement: string, onSwitched?: () => void) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  async function switchNow() {
    setSaving(true);
    setFailed(false);
    try {
      await switchAiModel(replacement);
      onSwitched?.();
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return { saving, failed, switchNow };
}
