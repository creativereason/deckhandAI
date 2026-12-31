import * as React from "react";
import { Bot, ChevronDown, ChevronRight, CircleHelp, Plus, RotateCcw, Search, Trash2, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FilterChip } from "@/components/ui/filter-chip";
import { Input } from "@/components/ui/input";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { StatusBadge } from "@/components/ui/status-badge";
import { Shell } from "./frame";

const noop = () => {};
const SECTIONS = { inbox: "Inbox", prospects: "Prospects", applied: "Applied" } as const;
type From = keyof typeof SECTIONS;
interface Gone { company: string; role: string; from: From; onBoard?: boolean; status?: "applied" | "screening"; fit?: "strong" | "good" | "weak" }
interface Batch { who: "you" | "Duet" | "unknown"; when: string; jobs: Gone[]; more?: number }

const BATCHES: Batch[] = [
  { who: "Duet", when: "today at 9:12 AM", jobs: [
    { company: "Harborline", role: "Director of Product Design", from: "prospects", fit: "strong" },
    { company: "Tidewell", role: "Principal Product Designer", from: "inbox", fit: "good" },
    { company: "Fernwood Health", role: "Design Director", from: "inbox", onBoard: true },
  ] },
  { who: "you", when: "Dec 22", jobs: [{ company: "Oakmere", role: "Head of UX", from: "applied", status: "screening" }] },
  { who: "unknown", when: "Nov 13", jobs: [
    { company: "Larkspur Labs", role: "Senior UX Designer", from: "inbox", fit: "weak" },
    { company: "Quillstone", role: "UX Manager", from: "inbox" },
  ], more: 23 },
];
const TOTAL = BATCHES.reduce((n, b) => n + b.jobs.length + (b.more ?? 0), 0);
const NAMES = { you: "you", Duet: "Duet", unknown: "" } as const;
const byline = (b: Batch) => (b.who === "unknown" ? `Deleted ${b.when}, by whom wasn't recorded` : `Deleted ${b.when} by ${NAMES[b.who]}`);

const Restore = ({ job }: { job: Gone }) => (job.onBoard
  ? <Button variant="ghost" size="sm">Open the one on your board</Button>
  : <Button variant="outline" size="sm" aria-label={`Restore ${job.company}`}><RotateCcw aria-hidden />Restore</Button>);

const Badges = ({ job }: { job: Gone }) => (
  <>
    {job.onBoard && <Badge variant="neutral">Already on your board</Badge>}
    {job.status && <StatusBadge kind="status" value={job.status} />}
    {job.fit && <StatusBadge kind="fit" value={job.fit} />}
  </>
);

const GoneRow = ({ job, line }: { job: Gone; line: string }) => (
  <ListRow title={job.company} meta={job.role} trailing={<Badges job={job} />} actions={<Restore job={job} />}>
    <p className="text-xs text-muted-foreground">{line}</p>
  </ListRow>
);

const SearchBox = ({ label }: { label: string }) => (
  <div className="relative w-80">
    <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
    <Input type="search" aria-label={label} placeholder="Search company or role" className="pl-10" />
  </div>
);

const Header = () => <PageHeader title="Deleted jobs" description={`${TOTAL} jobs. Restore puts a job back where it was, with its notes and history.`} breadcrumbs={[{ label: "Board", href: "#" }, { label: "Deleted jobs" }]} />;
const ShowMore = ({ n }: { n: number }) => <div><Button variant="ghost" size="sm"><ChevronDown aria-hidden />Show {n} more</Button></div>;

/* 7A: its own page, one flat list, newest first */
export const DeletedList = () => (
  <Shell active="Board" withAi>
    <Header />
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <SearchBox label="Search deleted jobs" />
        <div role="group" aria-label="Deleted by" className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Deleted by</span>
          <FilterChip pressed onPressedChange={noop}>Anyone</FilterChip>
          <FilterChip pressed={false} onPressedChange={noop}>You</FilterChip>
          <FilterChip pressed={false} onPressedChange={noop}>Your bots</FilterChip>
        </div>
      </div>
      <ListGroup>{BATCHES.flatMap((b) => b.jobs.map((job) => <GoneRow key={job.company} job={job} line={`${byline(b)} · Was in ${SECTIONS[job.from]}`} />))}</ListGroup>
      <ShowMore n={23} />
    </div>
  </Shell>
);

/* 7B: a fourth section on the board's List layout */
const Closed = ({ title, n }: { title: string; n: number }) => (
  <section className="rounded-lg border border-border bg-card p-4"><h2 className="flex min-h-8 items-center gap-2 text-base font-semibold"><ChevronRight className="size-4 text-muted-foreground" aria-hidden />{title}<Badge variant="neutral">{n}</Badge></h2></section>
);
const BoardTop = ({ withDeleted, layout }: { withDeleted?: boolean; layout: "list" | "pipeline" }) => (
  <>
    <PageHeader title="Board" description="12 applied · 18 prospects · 41 passed" />
    <div className="flex items-center gap-3">
      <SegmentedControl label="Board layout" value={layout} onChange={noop} options={[{ value: "pipeline", label: "Pipeline" }, { value: "list", label: "List" }]} />
      <SearchBox label="Search jobs" />
      <div className="ml-auto flex items-center gap-2">
        {withDeleted && <Button variant="ghost"><Trash2 aria-hidden />Deleted jobs</Button>}
        <Button><Plus aria-hidden />Add job</Button>
      </div>
    </div>
  </>
);
export const DeletedSection = () => (
  <Shell active="Board" withAi>
    <BoardTop layout="list" />
    <div role="group" aria-label="Show" className="flex items-center gap-2 py-4">
      <span className="text-xs font-medium text-muted-foreground">Show</span>
      {["Applied", "Prospects", "Passed", "Deleted"].map((s) => <FilterChip key={s} pressed onPressedChange={noop}>{s}</FilterChip>)}
    </div>
    <div className="flex flex-col gap-4">
      <Closed title="Applied" n={12} /><Closed title="Prospects" n={18} /><Closed title="Passed" n={41} />
      <section className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
        <h2 className="flex min-h-8 items-center gap-2 text-base font-semibold"><ChevronDown className="size-4 text-muted-foreground" aria-hidden />Deleted<Badge variant="neutral">{TOTAL}</Badge></h2>
        <ListGroup>{BATCHES.slice(0, 2).flatMap((b) => b.jobs.map((job) => <GoneRow key={job.company} job={job} line={`${byline(b)} · Was in ${SECTIONS[job.from]}`} />))}</ListGroup>
        <ShowMore n={25} />
      </section>
    </div>
  </Shell>
);

/* 7C: its own page, grouped by who deleted them and when */
const WHO = { you: { Icon: UserRound, title: "You" }, Duet: { Icon: Bot, title: "Duet" }, unknown: { Icon: CircleHelp, title: "Not recorded" } } as const;
const plural = (n: number) => (n === 1 ? "1 job" : `${n} jobs`);
const BatchCard = ({ batch }: { batch: Batch }) => {
  const { Icon, title } = WHO[batch.who];
  const count = batch.jobs.length + (batch.more ?? 0);
  const restorable = count - batch.jobs.filter((j) => j.onBoard).length;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"><Icon className="size-4" aria-hidden /></span>
        <div className="flex flex-1 flex-col"><h2 className="text-base font-semibold">{title}</h2><p className="text-xs text-muted-foreground">{plural(count)} deleted {batch.when}{batch.who === "unknown" && ". Deckhand wasn't keeping track of who yet."}</p></div>
        {restorable > 1 && <Button variant="outline" size="sm"><RotateCcw aria-hidden />Restore {plural(restorable)}</Button>}
      </div>
      <ListGroup>{batch.jobs.map((job) => <GoneRow key={job.company} job={job} line={`Was in ${SECTIONS[job.from]}`} />)}</ListGroup>
      {batch.more && <ShowMore n={batch.more} />}
    </section>
  );
};
export const DeletedGroups = () => (
  <Shell active="Board" withAi>
    <Header />
    <div className="flex flex-col gap-6">
      <SearchBox label="Search deleted jobs" />
      {BATCHES.map((b) => <BatchCard key={b.when} batch={b} />)}
    </div>
  </Shell>
);

/* How you reach 7A and 7C */
export const DeletedEntry = () => <Shell active="Board" withAi><BoardTop withDeleted layout="pipeline" /></Shell>;
