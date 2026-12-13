"use client";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { useCapabilities } from "@/components/use-capabilities";
import { BotCard } from "@/components/find-jobs/BotCard";
import { SearchCard } from "@/components/find-jobs/SearchCard";
import { useJobSearchPlan } from "@/components/find-jobs/use-job-search";

/** Two ways to fill the inbox without a browser scraper: searches Deckhand runs, or your own bot. */
/** True once when setup sent the person here to run their first search. The flag leaves the address so a reload doesn't search again. */
function useFirstRunFlag(): boolean {
  const [firstRun] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("run") === "first");
  useEffect(() => {
    if (firstRun) window.history.replaceState(null, "", window.location.pathname);
  }, [firstRun]);
  return firstRun;
}

export default function FindJobs() {
  const { plan, failed } = useJobSearchPlan();
  const firstRun = useFirstRunFlag();
  const capabilities = useCapabilities();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Find jobs"
        description="Search for openings that match your target titles, or let a bot you already use do the searching."
        className="pb-0"
      />
      <SearchCard plan={plan} failed={failed} autoRun={firstRun} />
      <BotCard agentApi={capabilities?.agentApi} titles={plan?.titles ?? []} />
    </div>
  );
}
