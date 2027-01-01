// Browser calls to /api/company-brief. Nothing here throws: each call says what happened.
import type { BriefReply, ResearchReply } from "@/lib/company-brief-types";

type Failed = { error: string };

async function call<T>(url: string, init: RequestInit, fallback: string): Promise<T | Failed> {
  try {
    const res = await fetch(url, init);
    const body = (await res.json().catch(() => ({}))) as { error?: unknown };
    if (res.ok) return body as T;
    return { error: typeof body.error === "string" ? body.error : fallback };
  } catch {
    return { error: fallback };
  }
}

export const loadBrief = (company: string) =>
  call<BriefReply>(`/api/company-brief?company=${encodeURIComponent(company)}`, { cache: "no-store" }, "Couldn't open the saved brief. Try again.");

export const requestResearch = (jobId: string, site?: string) =>
  call<ResearchReply>("/api/company-brief", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId, site }),
  }, "The research didn't work. Try again.");
