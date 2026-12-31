import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { ListRow } from "@/components/ui/list-row";
import { StatusBadge } from "@/components/ui/status-badge";
import type { Restoring } from "@/components/deleted/use-restore";
import type { DeletedJob, LiveCopy } from "@/lib/deleted-job-groups";
import { jobDetailHref } from "@/lib/job-detail";
import type { JobSection } from "@/lib/jobs";

const SECTION_NAMES: Record<JobSection, string> = {
  applied: "Applied", passed: "Passed", pending: "Inbox", prospect: "Prospects", local: "Prospects", staffing: "Prospects",
};

function LiveCopyLink({ copy, company }: { copy: LiveCopy; company: string }) {
  const inInbox = copy.section === "pending";
  const text = inInbox ? "Open your Inbox" : "Open the one on your board";
  return (
    <Link href={inInbox ? "/?view=inbox" : jobDetailHref(copy)} aria-label={`${text}: ${company}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
      {text}
    </Link>
  );
}

function RowAction({ job, busy, restore }: { job: DeletedJob } & Restoring) {
  if (job.onBoard) return <LiveCopyLink copy={job.onBoard} company={job.company} />;
  return (
    <Button variant="outline" size="sm" disabled={busy} aria-label={`Restore ${job.company}: ${job.role}`} onClick={() => restore([job.id])}>
      <RotateCcw aria-hidden />Restore
    </Button>
  );
}

function RowBadges({ job }: { job: DeletedJob }) {
  return (
    <span className="flex flex-wrap gap-2">
      {job.onBoard && <Badge variant="neutral">{job.onBoard.section === "pending" ? "Already in your Inbox" : "Already on your board"}</Badge>}
      {job.status && <StatusBadge kind="status" value={job.status} />}
      {job.fit && <StatusBadge kind="fit" value={job.fit} />}
    </span>
  );
}

/** Stacks on narrow containers so badges and buttons sit under the text instead of squeezing it. */
export function DeletedRow({ job, ...restoring }: { job: DeletedJob } & Restoring) {
  return (
    <ListRow className="flex-col @2xl:flex-row" title={job.company} meta={job.role} trailing={<RowBadges job={job} />} actions={<RowAction job={job} {...restoring} />}>
      <p className="text-xs text-muted-foreground">Was in {SECTION_NAMES[job.section]}</p>
    </ListRow>
  );
}
