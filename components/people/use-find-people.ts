"use client";
import { useEffect, useRef, useState } from "react";
import { findPeople, findPeopleStatus } from "@/components/people/contacts-client";
import type { FindPeopleResult, FindPeopleStatus } from "@/lib/found-people";

/** The last answer, with the website it was limited to and the place it looked near, if any. */
export type Found = FindPeopleResult & { site?: string; near?: string };

export type Search = { state: "idle" | "searching" | "found" } | { state: "failed"; message: string };

export function useFindStatus(): FindPeopleStatus | null {
  const [status, setStatus] = useState<FindPeopleStatus | null>(null);
  useEffect(() => {
    let active = true;
    findPeopleStatus().then((next) => { if (active) setStatus(next); });
    return () => { active = false; };
  }, []);
  return status;
}

function useMounted() {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  return mounted;
}

/** Each search costs money, so it runs only when asked, and the last answer stays until replaced or cleared. */
export function useFindPeople(jobId: string | undefined) {
  const status = useFindStatus();
  const [search, setSearch] = useState<Search>({ state: "idle" });
  const [result, setResult] = useState<Found | null>(null);
  const running = useRef(false);
  const lastSite = useRef<string | undefined>(undefined);
  const mounted = useMounted();

  /** True when it finished and the results are new. */
  async function run({ site, near }: { site?: string; near?: string } = {}): Promise<boolean> {
    if (running.current || !jobId) return false;
    running.current = true;
    lastSite.current = site;
    setSearch({ state: "searching" });
    const answer = await findPeople(jobId, { site, near: near || undefined });
    running.current = false;
    if (!mounted.current) return false;
    if ("error" in answer) {
      setSearch({ state: "failed", message: answer.error });
      return false;
    }
    setResult({ ...answer, site, near: near || undefined });
    setSearch({ state: "found" });
    return true;
  }
  const clear = () => { setResult(null); setSearch({ state: "idle" }); };
  return { status, search, result, run, retry: (near?: string) => run({ site: lastSite.current, near }), clear };
}
