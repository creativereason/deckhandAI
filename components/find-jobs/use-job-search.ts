"use client";
import { useCallback, useEffect, useState } from "react";
import type { JobSearchPlan, JobSearchStep } from "@/lib/job-search";

export interface RunSummary {
  added: number;
  found: number;
  searches: number;
  tokens: number;
  errors: string[];
}

export type RunState =
  | { status: "idle" }
  | { status: "running"; current: number; total: number; query: string; summary: RunSummary }
  | { status: "done"; summary: RunSummary }
  | { status: "failed"; error: string; summary: RunSummary };

export const EMPTY_SUMMARY: RunSummary = { added: 0, found: 0, searches: 0, tokens: 0, errors: [] };

/** The searches this install would run, or null while loading. `failed` when the plan can't load. */
export function useJobSearchPlan(version = 0): { plan: JobSearchPlan | null; failed: boolean } {
  const [plan, setPlan] = useState<JobSearchPlan | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch("/api/job-search")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data: JobSearchPlan) => setPlan(data))
      .catch(() => setFailed(true));
  }, [version]);
  return { plan, failed };
}

async function postStep(index: number): Promise<JobSearchStep> {
  const res = await fetch("/api/job-search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ index }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<JobSearchStep> & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `The search stopped (${res.status}).`);
  return data as JobSearchStep;
}

/** Adds one step to the running totals; a repeated error is listed once. */
export function addStep(summary: RunSummary, step: JobSearchStep): RunSummary {
  const errors = step.error && !summary.errors.includes(step.error) ? [...summary.errors, step.error] : summary.errors;
  return {
    added: summary.added + step.added,
    found: summary.found + step.found,
    searches: summary.searches + step.searches,
    tokens: summary.tokens + (step.tokens ?? 0),
    errors,
  };
}

/** Runs the plan's searches one request at a time, so each stays inside a serverless time limit. */
export function useRunJobSearch(plan: JobSearchPlan | null): { state: RunState; run: () => Promise<void> } {
  const [state, setState] = useState<RunState>({ status: "idle" });
  const run = useCallback(async () => {
    if (!plan || plan.passes.length === 0) return;
    let summary = EMPTY_SUMMARY;
    let index: number | null = 0;
    try {
      while (index !== null) {
        setState({ status: "running", current: index + 1, total: plan.passes.length, query: plan.passes[index].query, summary });
        const step = await postStep(index);
        summary = addStep(summary, step);
        index = step.next;
      }
      setState({ status: "done", summary });
    } catch (err) {
      setState({ status: "failed", error: err instanceof Error ? err.message : String(err), summary });
    }
  }, [plan]);
  return { state, run };
}
