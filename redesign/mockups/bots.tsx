import * as React from "react";
import { AlertTriangle, ArrowRight, Bot, Check, ChevronDown, Copy, Minus, Plus, Sparkles, UserRound } from "lucide-react";
import { Notice, SettingsSection } from "@/components/settings/SettingsSection";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { PageHeader } from "@/components/ui/page-header";
import { RadioGroup, RadioItem } from "@/components/ui/radio-group";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { AiFrame, Shell, TabStrip } from "./frame";
import { each, ROWS, spent, total, usd } from "./costs";

const link = "font-medium text-foreground underline underline-offset-4";
const Small = ({ children }: { children: React.ReactNode }) => <p className="text-xs text-muted-foreground">{children}</p>;
const BotBadge = ({ children = "Your bots" }: { children?: React.ReactNode }) => <Badge variant="info"><Bot aria-hidden />{children}</Badge>;
const AiBadge = () => <Badge variant="ai"><Sparkles aria-hidden />Deckhand&apos;s AI</Badge>;
const YouBadge = () => <Badge variant="outline"><UserRound aria-hidden />You</Badge>;

/** Work a bot can take over today or with the planned read-my-targets permission. */
const BOT_CAN = new Set(["Daily job search", "Find jobs", "Summarize new jobs", "Score new jobs", "Evaluate a job link"]);
/** The recommended split: the bot finds and summarizes, Deckhand scores. */
const BOT_DOES = new Set([...BOT_CAN].filter((n) => n !== "Score new jobs"));
const month = total(ROWS);
const auto = spent(ROWS[0]) + spent(ROWS[1]);
const costWithout = (names: Set<string>) => ROWS.filter((r) => !names.has(r.name)).reduce((n, r) => n + spent(r), 0);
const withBot = costWithout(BOT_DOES);
const botOnly = costWithout(BOT_CAN);

/* 2C: the usage page with a bot in the picture */
export const UsageBot = () => (
  <AiFrame active="Usage and cost">
    <SettingsSection title="Monthly AI cost: who should do the everyday work?" description="Estimates for a full month of Deckhand's own AI, based on your use on Claude Sonnet 4.6. Your bots' plans are separate.">
      <RadioGroup defaultValue="split" aria-label="Who does the everyday work" className="grid grid-cols-2 gap-3">
        <RadioItem value="split" label={`My bots find, Deckhand scores, ~${usd(withBot)} a month`} description="Muse and Duet search on their own plans. Deckhand removes duplicates and scores what's left." />
        <RadioItem value="bot" label={`My bots find and score, ~${usd(botOnly)} a month`} description="Your bots do both. Deckhand's AI only writes and answers." />
        <RadioItem value="low" label={`Deckhand, only when I ask, ~${usd(month - auto)} a month`} description="No bot. You press a button to search, score or summarize." />
        <RadioItem value="all" label={`Deckhand does it all, ~${usd(month + ROWS[2].runs * each(ROWS[2]))} a month`} description="No bot. Searches every weekday morning, then scores and summarizes." />
      </RadioGroup>
      <div><Button variant="ghost" size="sm"><ChevronDown aria-hidden />Choose feature by feature</Button></div>
      <div className="rounded-lg border border-border">
        <div className="grid grid-cols-[minmax(0,1fr)_8rem_12rem] gap-4 border-b border-border px-4 py-2 text-xs text-muted-foreground"><span>Feature</span><span className="text-right">Cost per use</span><span>Who does it</span></div>
        <div className="grid grid-cols-[minmax(0,1fr)_8rem_12rem] items-center gap-4 border-b border-border px-4 py-3 text-sm"><span className="font-medium">Catch duplicates</span><span className="text-right text-muted-foreground">Free</span><span className="px-3 text-muted-foreground">Deckhand, no AI</span></div>
        {ROWS.map((r) => (
          <div key={r.name} className="grid grid-cols-[minmax(0,1fr)_8rem_12rem] items-center gap-4 border-b border-border px-4 py-2 text-sm last:border-b-0">
            <span className="font-medium">{r.name}</span>
            <span className="text-right text-muted-foreground tabular-nums">{BOT_DOES.has(r.name) ? "None" : `${usd(each(r))} each`}</span>
            <Select aria-label={`Who does: ${r.name}`} defaultValue={BOT_DOES.has(r.name) ? "bot" : "deckhand"}>
              {BOT_CAN.has(r.name) && <><option value="bot">Any of my bots</option><option value="muse">Muse</option><option value="duet">Duet</option></>}
              <option value="deckhand">Deckhand&apos;s AI</option>
              <option value="off">Off</option>
            </Select>
          </div>
        ))}
      </div>
      <Small>A job is only scored once. If one of your bots already scored it, Deckhand leaves it alone.</Small>
    </SettingsSection>
  </AiFrame>
);

const Working = () => <Badge variant="success"><Check aria-hidden />Working</Badge>;

/* 3C: Find jobs when a bot does the searching */
export const FindBot = () => (
  <Shell active="Inbox" withAi>
    <PageHeader title="Inbox" description="New roles wait here until you keep or pass on them." className="pb-4" meta={<TabStrip tabs={["To review (6)", "Find jobs"]} active="Find jobs" />} />
    <div className="flex max-w-(--container-prose) flex-col gap-6">
      <div className="flex items-center gap-3"><span className="text-sm font-medium">Who searches?</span><SegmentedControl label="Who searches" value="bot" onChange={() => {}} options={[{ value: "deckhand", label: "Deckhand" }, { value: "bot", label: "My bots" }]} /></div>
      <SettingsSection title="Muse and Duet are searching for you" description="Each runs on its own plan and schedule. Deckhand combines what they find, removes repeats and scores the rest." actions={<Button variant="outline" size="sm"><Plus aria-hidden />Add a bot</Button>}>
        <ol className="grid grid-cols-4 gap-3">{([["14", "found today", "By Muse and Duet"], ["8", "repeats removed", "3 were found by both"], ["6", "added to your Inbox", "With a summary"], ["6", "scored by Deckhand", `About ${usd(6 * each(ROWS[0]))}`]]).map(([n, l, d]) => <li key={l} className="flex flex-col gap-1 rounded-md border border-border p-3"><span className="text-xl font-semibold tabular-nums">{n}</span><span className="text-sm font-medium">{l}</span><Small>{d}</Small></li>)}</ol>
        <ListGroup><ListRow title="Muse" meta="9 found, 4 added. Today, 6:10 AM" trailing={<Working />} /><ListRow title="Duet" meta="5 found, 2 added. Today, 7:04 AM" trailing={<Working />} /></ListGroup>
        <div className="flex flex-col gap-3 rounded-md bg-muted p-3">
          <p className="text-xs text-muted-foreground">Paste this into each bot, and ask it to repeat every weekday morning</p>
          <p className="text-sm">Get my targets from Deckhand. Search Indeed and the web for open roles that match. Ask Deckhand which ones I already track, check that the rest are still open, and add them with a two-sentence summary and notes. Deckhand will score them.</p>
          <div><Button variant="outline" size="sm"><Copy aria-hidden />Copy instructions</Button></div>
        </div>
        <div className="flex gap-4 text-sm"><a href="#" className={link}>See who does what</a><a href="#" className={link}>Manage your bots</a></div>
      </SettingsSection>
      <SettingsSection title="Watch companies" description="Deckhand checks their public job boards once a day, whoever does the searching." actions={<Button variant="outline" size="sm">Add company</Button>}>
        <ListGroup><ListRow title="Harborline" meta="Greenhouse, 14 open roles" trailing={<Badge variant="success"><Check aria-hidden />1 match</Badge>} /></ListGroup>
      </SettingsSection>
    </div>
  </Shell>
);

/* 6: connect a bot, and who does what */
export const BotConnect = () => (
  <AiFrame active="Bots">
    <SettingsSection title="Add a bot" description="Add as many as you like. Each gets its own key, so you can remove one without touching the others. New jobs always land in your Inbox first.">
      <div className="flex flex-col gap-2"><h3 className="text-sm font-medium">1. Which bot?</h3>
        <RadioGroup defaultValue="duet" aria-label="Which bot" className="grid grid-cols-5 gap-2">{[["duet", "Duet"], ["muse", "Muse"], ["grok", "Grok"], ["claude", "Claude Code"], ["other", "Other"]].map(([v, l]) => <RadioItem key={v} value={v} label={l} />)}</RadioGroup></div>
      <div className="flex flex-col gap-2"><h3 className="text-sm font-medium">2. What can it do?</h3>
        {[["Find jobs and add them to your Inbox", true], ["Read your target titles, pay floor and location", true], ["Check which jobs you already track", true], [`Ask Deckhand to score jobs, about ${usd(each(ROWS[0]))} each on your AI key`, true], ["Write its own scores, summaries and company notes", false], ["Move jobs around your board", false]].map(([l, on]) => <Checkbox key={String(l)} label={String(l)} defaultChecked={Boolean(on)} />)}
        <Small>It can never delete anything, and it can&apos;t see your resume, contact details or AI key.</Small></div>
      <div className="flex flex-col gap-2"><h3 className="text-sm font-medium">3. Add Deckhand to Duet</h3>
        <div className="flex flex-col gap-2 rounded-md bg-muted p-3 text-sm">
          <p className="flex justify-between gap-4"><span className="text-muted-foreground">Address</span><code className="font-mono text-xs">https://your-deckhand.example/api/mcp</code></p>
          <p className="flex justify-between gap-4"><span className="text-muted-foreground">Key</span><span>Created in the next step and shown once</span></p>
        </div></div>
      <div className="flex justify-end"><Button>Create key for Duet</Button></div>
    </SettingsSection>
  </AiFrame>
);

const YES = "yes", NO = "no";
const STAGES: [string, string, string, string, boolean][] = [
  ["Find openings", "Searches for your target titles", "Yes, with Indeed or other sources", "Web search", false],
  ["Catch duplicates", "Checks your whole board, passed jobs too", "Asks Deckhand", YES, false],
  ["Summarize", "What the company does and what you'd own", YES, YES, false],
  ["Score the fit", "Against your titles, pay floor and location", "Can, if you allow it", YES, true],
  ["Research the company", "Stage, size and news", "Adds it to the job's notes", "Brief with sources", true],
  ["Tailor resume and cover letter", "Exports Word files", NO, YES, true],
  ["Prep for interviews", "Talks through one job with you", "In the bot's own app", "In Ask Deckhand", true],
  ["Read your resume", "Fills in your profile during setup", NO, YES, true],
];
const Cell = ({ v }: { v: string }) => v === NO
  ? <span className="flex items-center gap-2 text-muted-foreground"><Minus className="size-4" aria-hidden />No</span>
  : <span className="flex items-center gap-2"><Check className="size-4 shrink-0 text-success" aria-hidden />{v === YES ? "Yes" : v}</span>;
const KeyNote = () => (
  <Notice title="Do you still need an AI key in Deckhand?"><p>Not for finding, tracking or removing duplicates. You need one for scoring, resumes, cover letters and Ask Deckhand. A bot can score too, if you allow it.</p></Notice>
);
export const WhoTable = () => (
  <AiFrame active="Bots">
    <div className="flex flex-col gap-1"><h2 className="text-xl font-semibold">Who does what</h2><p className="text-sm text-muted-foreground">What your own bots can take on, and what needs an AI key in Deckhand.</p></div>
    <table className="w-full border-separate border-spacing-0 rounded-lg border border-border bg-card text-sm">
      <thead><tr className="text-left">{[<span key="s" className="text-xs font-normal text-muted-foreground">Step</span>, <BotBadge key="b" />, <Badge key="d" variant="outline">Deckhand</Badge>, <AiBadge key="a" />].map((h, i) => <th key={i} scope="col" className="border-b border-border px-4 py-3">{h}</th>)}</tr></thead>
      <tbody>{STAGES.map(([t, d, b, a, key], i) => {
        const edge = i < STAGES.length - 1 && "border-b border-border";
        return <tr key={t}><th scope="row" className={cn("px-4 py-3 text-left font-normal", edge)}><span className="block font-medium">{t}</span><span className="text-xs text-muted-foreground">{d}</span></th><td className={cn("px-4 py-3", edge)}><Cell v={b} /></td><td className={cn("px-4 py-3", edge)}><Cell v={a} /></td><td className={cn("px-4 py-3", edge)}>{key ? <span className="font-medium">Needs your AI key</span> : <span className="text-muted-foreground">Not needed with bots</span>}</td></tr>;
      })}</tbody>
    </table>
    <KeyNote />
  </AiFrame>
);

const FLOW: [string, string, string, React.ReactNode][] = [
  ["Find", "Searches Indeed and the web, writes a summary", "14 found today", <BotBadge key="1" />],
  ["Check", "Removes jobs you already track", "8 repeats removed", <Badge key="2" variant="outline">Deckhand, no AI</Badge>],
  ["Score", "Rates the fit and says why", "6 scored", <AiBadge key="3" />],
  ["Decide", "Keep or pass in your Inbox", "6 to review", <YouBadge key="4" />],
  ["Apply", "Resume, letter and interview prep", "When you ask", <AiBadge key="5" />],
];
const Stat = ({ title, value, note, action }: { title: string; value: React.ReactNode; note: string; action: string }) => (
  <Card className="justify-between gap-4"><div className="flex flex-col gap-1"><p className="text-sm text-muted-foreground">{title}</p><div className="text-lg font-semibold">{value}</div><p className="text-sm text-muted-foreground">{note}</p></div><a href="#" className={cn(link, "self-start text-sm")}>{action}</a></Card>
);
/* 6B: the page AI & bots opens on */
export const WhoFlow = () => (
  <AiFrame active="Overview">
    <div className="flex flex-col gap-1"><h2 className="text-lg font-semibold">How a job moves through Deckhand</h2><p className="text-sm text-muted-foreground">Any of your bots can bring jobs in. Deckhand keeps one list, sorts it and helps you apply.</p></div>
    <ol className="grid grid-cols-5 gap-3">{FLOW.map(([t, d, now, who], i) => (
      <li key={t}><Card className="h-full justify-between gap-6"><div className="flex flex-col gap-2"><div className="flex items-center justify-between"><CardTitle>{t}</CardTitle>{i < FLOW.length - 1 && <ArrowRight className="size-4 text-muted-foreground" aria-hidden />}</div><p className="text-sm text-muted-foreground">{d}</p></div><div className="flex flex-col items-start gap-2"><span className="text-sm font-medium">{now}</span>{who}</div></Card></li>
    ))}</ol>
    <div className="grid grid-cols-3 gap-6">
      <Stat title="Bots" value="2 working, 1 quiet" note="Grok hasn't checked in for 4 days." action="Manage bots" />
      <Stat title="Deckhand's AI this month" value={`About ${usd(withBot)}`} note="Your bots' plans are separate." action="See usage and cost" />
      <Stat title="AI key" value="Claude Sonnet 4.6" note="Used for scoring, resumes, letters and Ask Deckhand." action="Change setup" />
    </div>
    <p className="text-sm text-muted-foreground">Not sure what needs an AI key? <a href="#" className={link}>See who does what</a></p>
  </AiFrame>
);

/* 6C and 6D: several bots, with Deckhand holding the one shared list */
const TEAM: [string, string, string, string, boolean][] = [
  ["Muse", "Finds, summarizes, researches", "Today, 6:10 AM", "9 added, 4 kept", true],
  ["Duet", "Finds, summarizes", "Today, 7:04 AM", "6 added, 3 kept", true],
  ["Grok", "Finds, researches", "4 days ago", "2 added, 1 kept", false],
];
const Grid = ({ cols, head, rows }: { cols: string; head: string[]; rows: React.ReactNode[][] }) => (
  <div className="rounded-lg border border-border">
    <div className={cn("grid gap-4 border-b border-border px-4 py-2 text-xs text-muted-foreground", cols)}>{head.map((h) => <span key={h}>{h}</span>)}</div>
    {rows.map((r, i) => <div key={i} className={cn("grid items-center gap-4 border-b border-border px-4 py-3 text-sm last:border-b-0", cols)}>{r.map((c, j) => <div key={j} className="min-w-0">{c}</div>)}</div>)}
  </div>
);
const Name = ({ t, d }: { t: string; d: string }) => <div className="flex flex-col"><span className="font-medium">{t}</span><Small>{d}</Small></div>;
const Team = () => (
  <SettingsSection title="Your bots" description="Every bot reads from and adds to the same Deckhand list, so nothing is added or scored twice." actions={<Button size="sm"><Plus aria-hidden />Add a bot</Button>}>
    <Grid cols="grid-cols-[minmax(0,1fr)_8rem_9rem_7rem]" head={["Bot", "Last check-in", "This week", "Status"]} rows={TEAM.map(([n, does, seen, week, on]) => [<Name key="n" t={n} d={does} />, seen, week, on ? <Working key="s" /> : <Badge key="s" variant="warning"><AlertTriangle aria-hidden />Quiet</Badge>])} />
    <p className="text-sm text-muted-foreground">Grok hasn&apos;t checked in for 4 days. It may have used up this month&apos;s free usage. Your other bots can still take its work.</p>
  </SettingsSection>
);
const Pick = ({ label, value, options }: { label: string; value: string; options: string[] }) => <Select aria-label={label} defaultValue={value}>{options.map((o) => <option key={o}>{o}</option>)}</Select>;
export const BotShared = () => (
  <AiFrame active="Bots">
    <Team />
    <SettingsSection title="Work waiting" description="Any bot you've allowed can pick these up. Deckhand gives each one to a single bot at a time, so two never do the same work.">
      <Grid cols="grid-cols-[minmax(0,1fr)_7rem_9rem_13rem]" head={["Work", "Waiting", "Who can take it", "If nobody does within a day"]} rows={[
        [<Name key="n" t="Summarize new jobs" d="Last done by Muse, 6:12 AM" />, "None", "Muse, Duet", <Pick key="p" label="Summarize fallback" value="Keep waiting" options={["Keep waiting", "Use Deckhand's AI"]} />],
        [<Name key="n" t="Score new jobs" d="Last done by Deckhand's AI, 7:05 AM" />, "None", "Deckhand's AI", <span key="p" className="text-muted-foreground">Always Deckhand&apos;s AI</span>],
        [<Name key="n" t="Research companies" d="Last done by Muse, yesterday" />, "4 companies", "Muse, Grok", <Pick key="p" label="Research fallback" value="Keep waiting" options={["Keep waiting", "Use Deckhand's AI"]} />],
      ]} />
      <Small>{`Researching the 4 waiting companies with Deckhand's AI would cost about ${usd(4 * each(ROWS[6]))}.`}</Small>
    </SettingsSection>
  </AiFrame>
);
const WHO = ["Muse", "Duet", "Grok", "Deckhand's AI", "Nobody"];
export const BotOrder = () => (
  <AiFrame active="Bots">
    <Team />
    <SettingsSection title="Who does what first" description="If the first choice hasn't done the work within a day, the backup can take it.">
      <Grid cols="grid-cols-[minmax(0,1fr)_12rem_12rem]" head={["Work", "First choice", "Backup"]} rows={[["Find jobs", "Muse", "Duet"], ["Summarize new jobs", "Muse", "Duet"], ["Score new jobs", "Duet", "Deckhand's AI"], ["Research companies", "Grok", "Muse"]].map(([t, a, b]) => [<span key="t" className="font-medium">{t}</span>, <Pick key="a" label={`${t}, first choice`} value={a} options={WHO} />, <Pick key="b" label={`${t}, backup`} value={b} options={WHO} />])} />
      <Small>Only Deckhand&apos;s AI uses your AI key. Your bots use their own plans.</Small>
    </SettingsSection>
  </AiFrame>
);

/* Site map: where every recommended design lives */
type Tag = "Exists" | "New" | "Moved";
type Node = [name: string, note: string, tag: Tag, design?: string];
const TAGS: Record<Tag, "outline" | "success" | "warning"> = { Exists: "outline", New: "success", Moved: "warning" };
const MAP: [string, string, Node[]][] = [
  ["Today", "Where things stand", [["Next steps", "Offers, interviews, strong new matches", "Exists"], ["Funnel", "Where every application stands", "Exists"]]],
  ["Board", "Jobs you kept", [["List or Pipeline", "Prospects through offers", "Exists"], ["Job page: Overview", "Fit and notes", "Exists", "4A"], ["Job page: Company", "Brief with sources", "New", "4A"], ["Job page: People", "Who might be hiring", "New", "4A"], ["Job page: Resume and letter", "Tailor and export", "Exists", "4A"]]],
  ["Inbox", "Jobs to decide on", [["To review", "Keep or pass, one at a time", "Exists"], ["Find jobs", "Deckhand or your bots search", "Moved", "3A, 3C"], ["Watch companies", "Inside Find jobs", "New", "3A, 3C"]]],
  ["AI & bots", "Who helps, and the cost", [["Overview", "How a job moves, at a glance", "New", "6B"], ["Bots", "Your bots and waiting work", "Moved", "6C"], ["Add a bot", "Opens from Bots", "Moved", "6"], ["Who does what", "Help page, opens from Overview", "New", "6A"], ["Usage and cost", "Monthly cost, who does each task", "New", "2C"], ["Setup", "AI key, model, web search", "Moved"]]],
  ["Settings", "About you", [["Profile", "Contact, titles, pay, location", "Exists"], ["Experience", "Work history, writing rules, import", "Exists", "1A"], ["Export style", "How documents look", "Exists"], ["Scraping", "Self-hosted installs only", "Exists"]]],
];
const TagBadge = ({ tag }: { tag: Tag }) => <Badge variant={TAGS[tag]}>{tag}</Badge>;
const Strip = ({ title, items }: { title: string; items: string[] }) => (
  <Card className="gap-3"><CardTitle>{title}</CardTitle><ol className="flex flex-wrap items-center gap-2 text-sm">{items.map((t, i) => <li key={t} className="flex items-center gap-2">{i > 0 && <ArrowRight className="size-4 text-muted-foreground" aria-hidden />}<span className="rounded-md bg-muted px-3 py-2">{t}</span></li>)}</ol></Card>
);
export const SiteMap = () => (
  <div className="flex flex-col gap-6 bg-background p-8">
    <div className="flex items-end justify-between gap-6"><PageHeader title="Site map with the recommended designs" description="Five pages in the main menu. Numbers match the designs on this canvas." className="pb-0" /><div className="flex shrink-0 items-center gap-2"><TagBadge tag="Exists" /><TagBadge tag="Moved" /><TagBadge tag="New" /></div></div>
    <Strip title="First visit" items={["Sign in", "Add an AI key, connect a bot, or both", "Resume, or paste from other AI tools (1A)", "Location, titles, pay", "Inbox with first jobs"]} />
    <div className="grid grid-cols-5 gap-4">{MAP.map(([page, why, nodes]) => (
      <div key={page} className="flex flex-col gap-2">
        <div className="rounded-lg border border-primary bg-primary-subtle p-3 text-primary-subtle-foreground"><h2 className="text-lg font-semibold">{page}</h2><p className="text-sm">{why}</p></div>
        <ul className="ml-3 flex flex-col gap-2 border-l border-border pl-3">{nodes.map(([n, d, tag, design]) => (
          <li key={n} className="flex flex-col gap-2 rounded-md border border-border bg-card p-3"><div><p className="text-sm font-medium">{n}</p><Small>{d}</Small></div><div className="flex gap-2"><TagBadge tag={tag} />{design && <Badge variant="info">{design}</Badge>}</div></li>
        ))}</ul>
      </div>
    ))}</div>
    <Strip title="A job's path" items={["Bots or Deckhand find it", "Repeats removed", "Scored", "Inbox: you keep or pass", "Board", "Job page: company, people, documents", "Applied"]} />
    <Card className="gap-3"><CardTitle>On every page</CardTitle><ul className="flex flex-col gap-2 text-sm"><li><span className="font-medium">Ask Deckhand</span> <span className="text-muted-foreground">opens beside whatever you&apos;re looking at.</span></li><li><span className="font-medium">Model shutdown notice (5A)</span> <span className="text-muted-foreground">links to AI &amp; bots, Setup. If the model has already stopped, the fix appears where it failed (5B).</span></li></ul></Card>
  </div>
);
