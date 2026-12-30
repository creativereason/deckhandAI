"use client";
import { useState } from "react";
import { parseAnswer, type Answer } from "@/lib/import-answer";

export interface PastedAnswer {
  id: number;
  source: string;
  text: string;
  error?: string;
}

const TOOLS = ["ChatGPT", "Claude", "Gemini"];
const MAX_ANSWERS = 6;
const blank = (id: number): PastedAnswer => ({ id, source: TOOLS[id] ?? "Another tool", text: "" });

/** The answers being pasted. The last one is open for editing. */
export function useAnswers() {
  const [answers, setAnswers] = useState<PastedAnswer[]>(() => [blank(0)]);
  const filled = answers.filter((a) => a.text.trim());

  const change = (id: number, patch: Partial<PastedAnswer>) =>
    setAnswers((all) => all.map((a) => (a.id === id ? { ...a, error: undefined, ...patch } : a)));
  const add = () => setAnswers((all) => [...all, blank(Math.max(...all.map((a) => a.id)) + 1)]);
  const remove = (id: number) => setAnswers((all) => (all.length > 1 ? all.filter((a) => a.id !== id) : [blank(0)]));

  /** Every filled answer parsed, or null after marking the ones that have nothing readable. */
  function read(): Answer[] | null {
    const parsed = filled.map((a) => ({ id: a.id, result: parseAnswer(a.text, a.source) }));
    const errors = new Map(parsed.flatMap((p) => (p.result.ok ? [] : [[p.id, p.result.error] as const])));
    setAnswers((all) => all.map((a) => ({ ...a, error: errors.get(a.id) })));
    if (errors.size) return null;
    return parsed.flatMap((p) => (p.result.ok ? [p.result.answer] : []));
  }

  const readLabel = filled.length ? `Read ${filled.length} ${filled.length === 1 ? "answer" : "answers"}` : "Read answers";

  return { answers, filled: filled.length, readLabel, canAdd: answers.length < MAX_ANSWERS, change, add, remove, read };
}

export type Answers = ReturnType<typeof useAnswers>;
