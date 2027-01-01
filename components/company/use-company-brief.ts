"use client";
import { useEffect, useRef, useState } from "react";
import { loadBrief, requestResearch } from "@/components/company/company-brief-client";
import type { BriefRecord, BriefStatus, ResearchReply } from "@/lib/company-brief-types";

export type Loaded = { state: "loading" } | { state: "failed"; message: string } | { state: "ready"; status: BriefStatus };
export type Running = { state: "idle" | "researching" } | { state: "failed"; message: string };
/** What the last research on this screen cost, and whether it was kept. */
export type LastRun = Omit<ResearchReply, "brief">;

/** The saved brief, asked for once the tab is first opened. */
function useSaved(company: string, opened: boolean) {
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const [record, setRecord] = useState<BriefRecord | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!opened) return;
    let active = true;
    loadBrief(company).then((reply) => {
      if (!active) return;
      if ("error" in reply) return setLoaded({ state: "failed", message: reply.error });
      setRecord(reply.brief);
      setLoaded({ state: "ready", status: reply.status });
    });
    return () => { active = false; };
  }, [company, opened, attempt]);
  const reload = () => { setLoaded({ state: "loading" }); setAttempt((n) => n + 1); };
  return { loaded, record, setRecord, reload };
}

/** Research costs money, so it runs only when asked, once at a time. */
function useResearch(jobId: string | undefined, onBrief: (brief: BriefRecord) => void) {
  const [running, setRunning] = useState<Running>({ state: "idle" });
  const [lastRun, setLastRun] = useState<LastRun | null>(null);
  const busy = useRef(false);
  const lastSite = useRef<string | undefined>(undefined);

  /** True when there is a new brief. */
  async function research(site?: string): Promise<boolean> {
    if (busy.current || !jobId) return false;
    busy.current = true;
    lastSite.current = site;
    setRunning({ state: "researching" });
    const reply = await requestResearch(jobId, site);
    busy.current = false;
    return settle(reply);
  }
  function settle(reply: ResearchReply | { error: string }): boolean {
    if ("error" in reply) {
      setRunning({ state: "failed", message: reply.error });
      return false;
    }
    onBrief(reply.brief);
    setLastRun({ costUsd: reply.costUsd, saved: reply.saved, foundNothing: reply.foundNothing });
    setRunning({ state: "idle" });
    return true;
  }
  return { running, lastRun, research, retry: () => research(lastSite.current) };
}

/** The old brief stays until a new one replaces it. */
export function useCompanyBrief(company: string, jobId: string | undefined, opened: boolean) {
  const saved = useSaved(company, opened);
  return { ...saved, ...useResearch(jobId, saved.setRecord) };
}
export type CompanyBriefState = ReturnType<typeof useCompanyBrief>;
