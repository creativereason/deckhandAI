import * as React from "react";
import { Building2, Check, ChevronDown, ExternalLink, Pencil, Plus, Search, Trash2, UserRound } from "lucide-react";
import { AskAIButton } from "@/components/ai/ai";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FilterChip } from "@/components/ui/filter-chip";
import { Input } from "@/components/ui/input";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { StatusBadge } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { Shell, TabStrip } from "./frame";

const noop = () => {};
const link = "font-medium text-foreground underline underline-offset-4";
const Small = ({ children }: { children: React.ReactNode }) => <p className="text-xs text-muted-foreground">{children}</p>;
const RULES = "Deckhand never guesses emails or signs in to LinkedIn. You send every message yourself.";

interface Person { name: string; title: string; why: string; source?: string; badge?: string; have?: boolean }
const CONTACTS: Person[] = [
  { name: "Priya Raman", title: "Senior Recruiter", why: "Named in the posting for Director of Product Design", source: "Job posting, Dec 28", badge: "Messaged Dec 29" },
  { name: "Jonah Feld", title: "Product Designer", why: "Added by you, Dec 30 · Met at a design meetup" },
];
const FOUND: Person[] = [
  { name: "Marcus Oyelaran", title: "VP of Design", why: "The posting says you'd report to the VP of Design", source: "harborline.example/team, today", badge: "Possible hiring manager" },
  { name: "Dana Whitlock", title: "Chief Product Officer", why: "Leads the group Design sits in", source: "harborline.example/leadership, today" },
  { name: "Tomás Reyes", title: "Design Manager", why: "Would be on the team you'd lead", source: "Harborline blog, Sep 2026" },
  { name: "Priya Raman", title: "Senior Recruiter", why: "Named on the careers page", source: "harborline.example/careers, today", have: true },
];

const PersonRow = ({ p, saved }: { p: Person; saved?: boolean }) => (
  <ListRow leading={<UserRound className="size-5" aria-hidden />} title={p.name} meta={p.title}
    trailing={p.badge && <Badge variant={saved ? "neutral" : "info"}>{saved && <Check aria-hidden />}{p.badge}</Badge>}
    actions={p.have ? <span className="flex items-center gap-1 text-sm text-muted-foreground"><Check className="size-4" aria-hidden />Already in your contacts</span> : <><AskAIButton size="sm">Draft a message</AskAIButton><Button variant="outline" size="sm">LinkedIn<ExternalLink aria-hidden /></Button>
      {saved ? <Button variant="ghost" size="icon-sm" aria-label={`Remove ${p.name}`}><Trash2 aria-hidden /></Button> : <Button size="sm" variant="outline" aria-label={`Add ${p.name} to your contacts`}><Plus aria-hidden />Add</Button>}</>}>
    <Small>{p.why}{p.source && <> · <a href="#" className="underline underline-offset-4">{p.source}</a></>}</Small>
  </ListRow>
);

const Group = ({ title, note, action, children }: { title: string; note?: string; action?: React.ReactNode; children: React.ReactNode }) => (
  <section className="flex flex-col gap-3">
    <div className="flex items-end justify-between gap-4"><div className="flex flex-col gap-1"><h2 className="text-base font-semibold">{title}</h2>{note && <p className="text-sm text-muted-foreground">{note}</p>}</div>{action}</div>
    {children}
  </section>
);

const JobTop = () => (
  <>
    <PageHeader className="pb-4" breadcrumbs={[{ label: "Board", href: "#" }, { label: "Prospects" }, { label: "Harborline, Director of Product Design" }]} title="Harborline" description="Director of Product Design"
      actions={<><Button variant="outline">View posting<ExternalLink aria-hidden /></Button><Button variant="outline">Move to<ChevronDown aria-hidden /></Button><Button><Pencil aria-hidden />Edit</Button></>}
      meta={<div className="flex gap-2"><StatusBadge kind="fit" value="strong" /><Badge variant="tone-info">Remote</Badge></div>} />
    <TabStrip tabs={["Overview", "People (2)", "Resume and letter"]} active="People (2)" />
  </>
);
const AddSomeone = () => <Button variant="outline" size="sm"><Plus aria-hidden />Add someone</Button>;

/* 8A, before pressing: what's free, then the one paid step */
export const PeopleBefore = () => (
  <Shell active="Board" withAi>
    <JobTop />
    <div className="flex flex-col gap-6 pt-6">
      <Group title="Your contacts at Harborline" note="They show on both jobs you're tracking here." action={<AddSomeone />}>
        <ListGroup>{CONTACTS.map((p) => <PersonRow key={p.name} p={p} saved />)}</ListGroup>
      </Group>
      <div className="flex items-center justify-between gap-6 rounded-lg border border-border bg-card p-4">
        <div className="flex flex-col gap-1"><h2 className="text-base font-semibold">Find more people at Harborline</h2><p className="text-sm text-muted-foreground">Checks its team, leadership and blog pages, then the web. Usually about $0.04. Only people you add are saved.</p></div>
        <AskAIButton>Find people</AskAIButton>
      </div>
      <Group title="Look yourself on LinkedIn" note="Free. Opens in your own account.">
        <div className="flex gap-2">{["VP of Design", "Head of Product", "Design recruiter"].map((t) => <Button key={t} variant="outline" size="sm"><Search aria-hidden />{t} at Harborline<ExternalLink aria-hidden /></Button>)}</div>
      </Group>
      <Small>{RULES}</Small>
    </div>
  </Shell>
);

/* 8A, adding someone you found yourself: opens in place, above the list */
export const PeopleAdd = () => (
  <Shell active="Board" withAi>
    <JobTop />
    <div className="flex flex-col gap-6 pt-6">
      <Group title="Your contacts at Harborline" note="They show on both jobs you're tracking here.">
        <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
          <h3 className="text-base font-semibold">Add someone at Harborline</h3>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Name">{(f) => <Input {...f} defaultValue="Elena Marsh" />}</Field>
            <Field label="Title" optional>{(f) => <Input {...f} defaultValue="Director of Research" />}</Field>
          </div>
          <Field label="Link" optional hint="Their LinkedIn profile or a page that mentions them.">{(f) => <Input {...f} type="url" placeholder="https://" />}</Field>
          <Field label="Note" optional hint="How you know them, or who referred you.">{(f) => <Textarea {...f} rows={2} defaultValue="Sam referred me" />}</Field>
          <div className="flex justify-end gap-2"><Button variant="ghost">Cancel</Button><Button>Add to contacts</Button></div>
        </div>
        <ListGroup>{CONTACTS.map((p) => <PersonRow key={p.name} p={p} saved />)}</ListGroup>
      </Group>
      <Small>{RULES}</Small>
    </div>
  </Shell>
);

/* 8A, after */
export const PeopleAfter = () => (
  <Shell active="Board" withAi>
    <JobTop />
    <div className="flex flex-col gap-6 pt-6">
      <Group title="Your contacts at Harborline" note="They show on both jobs you're tracking here." action={<AddSomeone />}>
        <ListGroup>{CONTACTS.map((p) => <PersonRow key={p.name} p={p} saved />)}</ListGroup>
      </Group>
      <Group title="Found just now" note="Possible contacts, best match first. Check the source before you write." action={<Button variant="ghost" size="sm">Clear these</Button>}>
        <ListGroup>{FOUND.map((p) => <PersonRow key={p.name} p={p} />)}</ListGroup>
      </Group>
      <div className="flex items-center justify-between gap-4 text-sm"><p className="text-muted-foreground">Wrong Harborline? <a href="#" className={link}>Choose another company</a></p><Small>This search cost $0.04</Small></div>
      <Small>{RULES}</Small>
    </div>
  </Shell>
);

/* 8B: every company in one place */
interface Company { name: string; jobs: string; people: string[]; todo?: string }
const COMPANIES: Company[] = [
  { name: "Harborline", jobs: "Director of Product Design, and 1 more", people: ["Priya Raman, Senior Recruiter", "Jonah Feld, Product Designer"], todo: "1 not messaged" },
  { name: "Fernwood Health", jobs: "Design Director", people: ["Elise Okafor, Head of Talent"] },
  { name: "Tidewell", jobs: "Principal Product Designer", people: [] },
  { name: "Oakmere", jobs: "Head of UX", people: [] },
];
const CompanyRow = ({ c }: { c: Company }) => (
  <ListRow leading={<Building2 className="size-5" aria-hidden />} title={c.name} meta={c.jobs} trailing={c.todo && <Badge variant="warning">{c.todo}</Badge>}
    actions={c.people.length ? <Button variant="outline" size="sm">See contacts</Button> : <><Button variant="outline" size="sm" aria-label={`Add someone at ${c.name}`}><Plus aria-hidden />Add someone</Button><AskAIButton size="sm">Find people</AskAIButton></>}>
    <Small>{c.people.length ? c.people.join(" · ") : "No contacts yet"}</Small>
  </ListRow>
);
export const PeopleCompanies = () => (
  <Shell active="Board" withAi>
    <PageHeader title="Board" description="12 applied · 18 prospects · 41 passed" />
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <SegmentedControl label="Board layout" value="people" onChange={noop} options={[{ value: "pipeline", label: "Pipeline" }, { value: "list", label: "List" }, { value: "people", label: "People" }]} />
        <div className="relative w-80"><Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input type="search" aria-label="Search companies and people" placeholder="Search company or person" className="pl-10" /></div>
        <Button className="ml-auto"><Plus aria-hidden />Add job</Button>
      </div>
      <div role="group" aria-label="Show" className="flex items-center gap-2"><span className="text-xs font-medium text-muted-foreground">Show</span><FilterChip pressed onPressedChange={noop}>All</FilterChip><FilterChip pressed={false} onPressedChange={noop}>No contacts yet</FilterChip><FilterChip pressed={false} onPressedChange={noop}>Not messaged</FilterChip></div>
      <ListGroup>{COMPANIES.map((c) => <CompanyRow key={c.name} c={c} />)}</ListGroup>
      <Small>Companies where you have a prospect or an open application. Finding people usually costs about $0.04 a company. {RULES}</Small>
    </div>
  </Shell>
);
