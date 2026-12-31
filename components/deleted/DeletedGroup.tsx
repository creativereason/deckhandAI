"use client";
import { useId, useState } from "react";
import { Bot, ChevronDown, CircleHelp, RotateCcw, UserRound } from "lucide-react";
import { plural } from "@/components/ai-page/money";
import { Button } from "@/components/ui/button";
import { ListGroup } from "@/components/ui/list-row";
import { DeletedRow } from "@/components/deleted/DeletedRow";
import type { Restoring } from "@/components/deleted/use-restore";
import type { DeletedBy, DeletedGroup as Group } from "@/lib/deleted-job-groups";

const FIRST_ROWS = 5;

function who(by: DeletedBy) {
  if (by.kind === "you") return { Icon: UserRound, name: "You" };
  if (by.kind === "unknown") return { Icon: CircleHelp, name: "Not recorded" };
  return { Icon: Bot, name: by.name };
}

function GroupHeading({ group, titleId, busy, restore }: { group: Group; titleId: string } & Restoring) {
  const { Icon, name } = who(group.by);
  const ids = group.jobs.filter((job) => !job.onBoard).map((job) => job.id);
  const note = group.by.kind === "unknown" ? ". Deckhand wasn't keeping track of who yet." : "";
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"><Icon className="size-4" aria-hidden /></span>
      <div className="flex min-w-0 flex-1 flex-col">
        <h2 id={titleId} className="text-base font-semibold">{name}</h2>
        <p className="text-xs text-muted-foreground">{`${plural(group.jobs.length, "job")} deleted ${group.day}${note}`}</p>
      </div>
      {ids.length > 1 && <Button variant="outline" size="sm" disabled={busy} onClick={() => restore(ids)}><RotateCcw aria-hidden />Restore {plural(ids.length, "job")}</Button>}
    </div>
  );
}

export function DeletedGroup({ group, ...restoring }: { group: Group } & Restoring) {
  const [all, setAll] = useState(false);
  const titleId = useId();
  const shown = all ? group.jobs : group.jobs.slice(0, FIRST_ROWS);
  const hidden = group.jobs.length - shown.length;
  return (
    <section aria-labelledby={titleId} className="@container flex flex-col gap-3">
      <GroupHeading group={group} titleId={titleId} {...restoring} />
      <ListGroup>{shown.map((job) => <DeletedRow key={job.id} job={job} {...restoring} />)}</ListGroup>
      {hidden > 0 && <div><Button variant="ghost" size="sm" onClick={() => setAll(true)}><ChevronDown aria-hidden />Show {hidden} more</Button></div>}
    </section>
  );
}
