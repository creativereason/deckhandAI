"use client";
import { useEffect, useState } from "react";
import TargetCompanies from "@/components/find-jobs/TargetCompanies";
import { useCapabilities } from "@/components/use-capabilities";
import { BotCard } from "@/components/find-jobs/BotCard";
import { SearchCard } from "@/components/find-jobs/SearchCard";
import { useJobSearchPlan } from "@/components/find-jobs/use-job-search";

/** True once when setup sent the person here to run their first search. The flag leaves the address so a reload doesn't search again. */
function useFirstRunFlag(): boolean {
  const [firstRun] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("run") === "first");
  useEffect(() => {
    if (!firstRun) return;
    const params = new URLSearchParams(window.location.search);
    params.delete("run");
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  }, [firstRun]);
  return firstRun;
}

/** Two ways to fill the inbox without a browser scraper: searches Deckhand runs, or your own bot. Shown as a tab of the inbox. */
export default function FindJobs() {
  const [companiesVersion, setCompaniesVersion] = useState(0);
  const { plan, failed } = useJobSearchPlan(companiesVersion);
  const firstRun = useFirstRunFlag();
  const capabilities = useCapabilities();
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">Search for openings that match your target titles, or let a bot you already use do the searching.</p>
      <SearchCard plan={plan} failed={failed} autoRun={firstRun} />
      <TargetCompanies onSaved={() => setCompaniesVersion((v) => v + 1)} />
      <BotCard agentApi={capabilities?.agentApi} titles={plan?.titles ?? []} />
    </div>
  );
}
