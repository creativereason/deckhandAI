"use client";
import { useEffect, useState } from "react";
import { workerFor } from "@/lib/ai-features";
import type { AppConfig } from "@/lib/config";

export type Choices = Pick<AppConfig, "ai_features" | "daily_search">;

/**
 * Who does each AI task, read once from the saved config. null while loading. A failed read
 * answers "nothing chosen": the server enforces the real choice either way.
 */
export function useAiChoices(): Choices | null {
  const [choices, setChoices] = useState<Choices | null>(null);
  useEffect(() => {
    fetch("/api/config", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : {}))
      .then((config: Choices) => setChoices({ ai_features: config.ai_features, daily_search: config.daily_search }))
      .catch(() => setChoices({}));
  }, []);
  return choices;
}

/** Scoring waits for a press: the Inbox then offers buttons for it. */
export function useScoreButtons(): boolean {
  const choices = useAiChoices();
  if (!choices) return false;
  const worker = workerFor(choices, "score");
  return worker === "ask" || worker === "bots";
}
