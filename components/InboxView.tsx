"use client";
import { useEffect, useState } from "react";
import { Inbox } from "lucide-react";
import ScrapeReviewQueue from "@/components/ScrapeReviewQueue";
import TriageView from "@/components/TriageView";
import { ScoreAllButton } from "@/components/ScoreButtons";
import { useScoreButtons } from "@/components/use-ai-choices";
import FindJobs from "@/components/find-jobs/FindJobs";
import WatchAutoCheck from "@/components/find-jobs/WatchAutoCheck";
import { useInboxTab } from "@/components/use-board-view";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/states";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { InboxTab } from "@/lib/board-view";
import type { JobsData, PendingJob } from "@/lib/jobs";
import { inboxModeFromStorage, type InboxMode } from "@/lib/triage";

const MODE_STORAGE_KEY = "inbox-mode";

type InboxProps = { pending: PendingJob[]; onUpdate: () => void; onBackToBoard: () => void; board?: JobsData };

/** The inbox has two tabs: review what is waiting, or go find more. */
export default function InboxView(props: InboxProps) {
  const [tab, setTab] = useInboxTab();
  return (
    <Tabs value={tab} onValueChange={(value) => setTab(value as InboxTab)}>
      <WatchAutoCheck onAdded={props.onUpdate} />
      <TabsList>
        <TabsTrigger value="review">Review{props.pending.length > 0 ? ` (${props.pending.length})` : ""}</TabsTrigger>
        <TabsTrigger value="find">Find jobs</TabsTrigger>
      </TabsList>
      <TabsContent value="review"><ReviewQueue {...props} onFindJobs={() => setTab("find")} /></TabsContent>
      <TabsContent value="find"><FindJobs /></TabsContent>
    </Tabs>
  );
}

function ReviewQueue({ pending, onUpdate, onBackToBoard, board, onFindJobs }: InboxProps & { onFindJobs: () => void }) {
  const [mode, setMode] = useState<InboxMode>("triage");
  const [startAt, setStartAt] = useState<PendingJob | undefined>();
  const canScore = useScoreButtons();

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMode(inboxModeFromStorage(localStorage.getItem(MODE_STORAGE_KEY)));
    } catch {
      // storage can be blocked; the default mode is fine
    }
  }, []);

  function choose(next: InboxMode) {
    setStartAt(undefined);
    setMode(next);
    try {
      localStorage.setItem(MODE_STORAGE_KEY, next);
    } catch {
      // not remembered, still works
    }
  }

  if (pending.length === 0) {
    return (
      <Card padding="none">
        <EmptyState
          icon={<Inbox />}
          title="Your inbox is empty"
          description="New jobs from searches and bots show up here for you to approve or dismiss."
          action={<div className="flex flex-wrap justify-center gap-2"><Button onClick={onFindJobs}>Find jobs</Button><Button onClick={onBackToBoard} variant="outline">Back to board</Button></div>}
        />
      </Card>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl<InboxMode> label="Inbox mode" value={mode} onChange={choose} options={[{ value: "triage", label: "Triage" }, { value: "list", label: "List" }]} className="self-start" />
        {canScore && <ScoreAllButton pending={pending} onUpdate={onUpdate} />}
      </div>
      {mode === "triage"
        ? <TriageView key={startAt ? `${startAt.id ?? startAt.company}|${startAt.role}` : "queue"} pending={pending} onUpdate={onUpdate} onBackToBoard={onBackToBoard} startAt={startAt} board={board} />
        : <ScrapeReviewQueue pending={pending} onUpdate={onUpdate} onOpen={(job) => { setStartAt(job); setMode("triage"); }} />}
    </div>
  );
}
