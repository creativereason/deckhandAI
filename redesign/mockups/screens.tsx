import * as React from "react";
import { AlertTriangle, Building2, CalendarClock, Check, ChevronDown, ChevronRight, Copy, ExternalLink, FileText, Pencil, Play, Plus, RefreshCw, Search, Trash2, UserRound } from "lucide-react";
import { AIInsight, AskAIButton, PromptChip } from "@/components/ai/ai";
import { Notice, SettingsSection } from "@/components/settings/SettingsSection";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";

import { Input } from "@/components/ui/input";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { PageHeader } from "@/components/ui/page-header";
import { RadioGroup, RadioItem } from "@/components/ui/radio-group";
import { StatusBadge } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { Dialog, SettingsFrame, Shell, Switch, TabStrip } from "./frame";
import { each, ROWS, spent, total, usd, type Row } from "./costs";

const link = "font-medium text-foreground underline underline-offset-4";
const Muted = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>;
const Small = ({ children }: { children: React.ReactNode }) => <p className="text-xs text-muted-foreground">{children}</p>;

/* ---------- 1. Import from another AI tool (slice 30) ---------- */
const PROMPT = "I'm moving my job search to a new tool. Using only what you remember about me and our past conversations, write out: target job titles, minimum salary or rate, location and remote preferences, companies I'm interested in or want to avoid, deal-breakers… Write \"unknown\" for anything you don't know. Don't guess.";
const PASTED_2 = "Minimum salary: $175,000\nInterested in: Fernwood Health, Tidewell\nAvoid: gambling\nWriting style: plain, short sentences\nApplied: Fernwood Health Inc., Director of Design, November";
const PromptBox = ({ text = PROMPT }: { text?: string }) => (
  <div className="flex flex-col gap-3 rounded-md bg-muted p-3">
    <p className="text-sm">{text}</p>
    <div><Button variant="outline" size="sm"><Copy aria-hidden />Copy prompt</Button></div>
  </div>
);
const Step = ({ n, title, children }: { n: number; title: string; children: React.ReactNode }) => (
  <section className="flex gap-3">
    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-subtle text-xs font-semibold text-primary-subtle-foreground">{n}</span>
    <div className="flex min-w-0 flex-1 flex-col gap-2"><h3 className="text-sm font-medium">{title}</h3>{children}</div>
  </section>
);

const Added = ({ from, start }: { from: string; start: string }) => (
  <div className="flex items-center gap-3 rounded-md border border-border py-1 pr-1 pl-3 text-sm"><Check className="size-4 shrink-0 text-success" aria-hidden /><span className="shrink-0 font-medium">{from}</span><span className="min-w-0 flex-1 truncate text-muted-foreground">{start}</span><Button variant="ghost" size="sm" aria-label={`Remove ${from} answer`}><Trash2 aria-hidden />Remove</Button></div>
);
/** Several answers, one paste box. Finished answers fold into a row, and all of them are read together. */
const Answers = ({ rows, className }: { rows: number; className?: string }) => (
  <div className={cn("flex flex-col gap-2", className)}>
    <Added from="ChatGPT" start="Target titles: Director of Product Design, Head of Design" />
    <div className="flex items-center justify-between gap-3"><span className="text-sm text-muted-foreground">Answer 2, from</span><Input aria-label="Which tool is this answer from?" className="w-48" defaultValue="Claude" /></div>
    <Textarea aria-label="Answer from Claude" rows={rows} className="flex-1" defaultValue={PASTED_2} />
    <div><Button variant="outline" size="sm"><Plus aria-hidden />Add another answer</Button></div>
    <Small>Deckhand combines repeats, and you check everything before it&apos;s saved.</Small>
  </div>
);

export const ImportA = () => (
  <Dialog step={2} title="Bring in what you already have" description="Step 2 of 8. Use a resume, other AI tools, or both." footer={<><Button variant="ghost" className="mr-auto">Back</Button><Button variant="outline">Skip for now</Button><Button>Read 2 answers</Button></>}>
    <TabStrip tabs={["Resume", "Other AI tools"]} active="Other AI tools" />
    <Muted>ChatGPT, Claude and Gemini may already know your pay floor, target titles and past applications.</Muted>
    <Step n={1} title="Copy this into each tool you use"><PromptBox /></Step>
    <Step n={2} title="Paste each answer here">
      <Answers rows={5} />
    </Step>
  </Dialog>
);

export const ImportB = () => (
  <Dialog step={3} total={9} size="lg" title="Fill in what your resume left out" description="Step 3 of 9. Optional. If you've talked about your job search with ChatGPT, Claude or Gemini, it can answer these for you." footer={<><Button variant="ghost" className="mr-auto">Back</Button><Button variant="outline">Skip for now</Button><Button>Read 2 answers</Button></>}>
    <div className="grid grid-cols-2 gap-6">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">From your resume</h3>
          {["Work history, 4 roles", "Education and skills", "Contact details"].map((t) => <p key={t} className="flex items-center gap-2 text-sm"><Check className="size-4 text-success" aria-hidden />{t}</p>)}
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Still missing</h3>
          <div className="flex flex-wrap gap-2">{["Pay floor", "Remote or hybrid", "Target companies", "Deal-breakers", "Writing style", "Jobs in progress"].map((t) => <Badge key={t} variant="outline">{t}</Badge>)}</div>
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">A prompt that asks only for those</h3>
          <PromptBox text="Using only what you remember about me, tell me: my minimum salary or rate, remote or hybrid preference, companies I like or want to avoid, deal-breakers, how I like my writing to sound, and jobs I've applied to. Write “unknown” instead of guessing." />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Paste each answer</h3>
        <Answers rows={8} className="flex-1" />
      </div>
    </div>
  </Dialog>
);

const Found = ({ label, value, from, action }: { label: string; value: string; from: string; action?: string }) => (
  <div className="flex items-start gap-3 border-b border-border py-3 last:border-b-0">
    <Checkbox defaultChecked aria-label={`Save ${label}`} />
    <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm"><span className="font-medium">{label}</span><span className="text-muted-foreground">{value}</span>{action && <a href="#" className={cn(link, "self-start")}>{action}</a>}</div>
    <Badge variant="outline">{from}</Badge>
  </div>
);
export const ImportReview = () => (
  <Dialog size="lg" title="Check what we found" description="We combined 2 answers and removed the repeats. Nothing is saved until you press Save." footer={<><Button variant="ghost" className="mr-auto">Back</Button><Button>Save 4 answers and 1 job</Button></>}>
    <section className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 text-sm font-medium">Minimum salary doesn&apos;t match<Badge variant="warning"><AlertTriangle aria-hidden />Pick one</Badge></h3>
      <RadioGroup defaultValue="keep" aria-label="Minimum salary" className="grid grid-cols-3">
        <RadioItem value="keep" label="$170,000" description="What you entered" />
        <RadioItem value="a" label="$185,000" description="From ChatGPT" />
        <RadioItem value="b" label="$175,000" description="From Claude" />
      </RadioGroup>
    </section>
    <section className="flex flex-col">
      <h3 className="text-sm font-medium">New answers</h3>
      <Found label="Remote preference" value="Remote, or hybrid up to 2 days" from="ChatGPT" />
      <Found label="Target companies" value="Harborline, Fernwood Health, Tidewell" from="Both" />
      <Found label="Deal-breakers" value="Ad tech, gambling" from="Both" />
      <Found label="Writing style" value="Plain, short sentences" from="Claude" />
    </section>
    <section className="flex flex-col">
      <h3 className="text-sm font-medium">Jobs in progress</h3>
      <Found label="Fernwood Health, Design Director" value="Applied Nov 18. Claude called it Director of Design, so we made it one job. It goes to your Inbox first." from="Both" action="These are two different jobs" />
    </section>
    <Muted>Your target titles already match, so there&apos;s nothing to change there.</Muted>
  </Dialog>
);

/* ---------- 2. AI usage and switches (slices 32 and 33) ---------- */
const ON = ROWS.filter((r) => !r.off);
const month = total(ROWS);
const auto = ROWS.filter((r) => r.auto);
const manual = ROWS.filter((r) => !r.auto);
const BillNote = () => <Small>Estimates use your model&apos;s list price, checked Dec 23, 2026. Your provider&apos;s bill is the real number, and free-tier use may cost nothing.</Small>;

const UsageRow = ({ r }: { r: Row }) => (
  <div className="grid grid-cols-[minmax(0,1fr)_7rem_7rem_5rem_3rem] items-center gap-3 border-b border-border px-4 py-3 text-sm last:border-b-0">
    <div className="flex flex-col"><span className="font-medium">{r.name}</span><span className="text-xs text-muted-foreground">{r.note}</span></div>
    <span className="text-right text-muted-foreground tabular-nums">{each(r) < 0.01 ? usd(each(r)) : `about ${usd(each(r))}`}</span>
    <span className="text-right text-muted-foreground tabular-nums">{r.off ? "Off" : `${r.runs} ${r.unit}`}</span>
    <span className="text-right font-medium tabular-nums">{usd(spent(r))}</span>
    <span className="flex justify-end"><Switch on={!r.off} label={r.name} /></span>
  </div>
);
const UsageGroup = ({ title, hint, rows }: { title: string; hint: string; rows: Row[] }) => (
  <section className="flex flex-col gap-2">
    <div><h3 className="text-sm font-medium">{title}</h3><Small>{hint}</Small></div>
    <div className="rounded-lg border border-border bg-card">
      <div className="grid grid-cols-[minmax(0,1fr)_7rem_7rem_5rem_3rem] gap-3 border-b border-border px-4 py-2 text-xs text-muted-foreground"><span>Feature</span><span className="text-right">Each time</span><span className="text-right">This month</span><span className="text-right">Spent</span><span className="text-right">On</span></div>
      {rows.map((r) => <UsageRow key={r.name} r={r} />)}
    </div>
  </section>
);
export const UsageA = () => (
  <SettingsFrame active="AI usage">
    <div className="flex items-end justify-between gap-4">
      <div className="flex flex-col gap-1"><h2 className="text-xl font-semibold">About {usd(month)} in December</h2><Muted>Claude Sonnet 4.6. <a href="#" className={link}>Change model</a></Muted></div>
      <Button variant="outline">Turn off everything automatic</Button>
    </div>
    <UsageGroup title="Runs by itself" hint="Turning one off leaves a button so you can still run it by hand." rows={auto} />
    <UsageGroup title="Runs when you ask" hint="Turning one off hides its button." rows={manual} />
    <BillNote />
  </SettingsFrame>
);

const low = month - spent(ROWS[0]) - spent(ROWS[1]);
const all = month + ROWS[2].runs * each(ROWS[2]);
export const UsageB = () => {
  const sorted = [...ON].sort((a, b) => spent(b) - spent(a));
  const max = spent(sorted[0]);
  return (
    <SettingsFrame active="AI usage">
      <SettingsSection title="Monthly AI cost: how much should Deckhand do by itself?" description="Estimates for a full month, based on your own use on Claude Sonnet 4.6.">
        <RadioGroup defaultValue="balanced" aria-label="Automatic AI use" className="grid grid-cols-3 gap-3">
          <RadioItem value="low" label={`Only when I ask, ~${usd(low)} a month`} description="Nothing runs by itself. You press a button to score or summarize a job." />
          <RadioItem value="balanced" label={`Score new jobs, ~${usd(month)} a month`} description="New jobs are scored and summarized. You start searches yourself." />
          <RadioItem value="all" label={`Search daily too, ~${usd(all)} a month`} description="Also searches for new jobs every weekday morning." />
        </RadioGroup>
        <div><Button variant="ghost" size="sm"><ChevronRight aria-hidden />Choose feature by feature</Button></div>
      </SettingsSection>
      <SettingsSection title={`About ${usd(month)} so far in December`} description="Where it went, by feature.">
        <div className="flex flex-col gap-3">
          {sorted.map((r) => (
            <div key={r.name} className="grid grid-cols-[11rem_minmax(0,1fr)_4rem] items-center gap-3 text-sm">
              <span>{r.name}</span>
              <span className="h-3 rounded-sm bg-muted"><span className="block h-3 rounded-sm bg-primary" style={{ width: `${(spent(r) / max) * 100}%` }} /></span>
              <span className="text-right font-medium tabular-nums">{usd(spent(r))}</span>
            </div>
          ))}
        </div>
        <BillNote />
      </SettingsSection>
    </SettingsFrame>
  );
};

/* ---------- 3. Find jobs: cost, daily search, watched companies ---------- */
const FIND = ROWS[3];
const InboxTop = () => (
  <PageHeader title="Inbox" description="New roles wait here until you keep or pass on them." className="pb-4" meta={<TabStrip tabs={["To review (6)", "Find jobs"]} active="Find jobs" />} />
);
const Queries = () => (
  <ul className="flex flex-col gap-1">{["\"Director of Product Design\" remote", "\"Head of Design\" remote", "\"Director of Product Design\" Austin", "\"Head of Design\" Austin"].map((q) => <li key={q}><code className="font-mono text-xs text-muted-foreground">{q}</code></li>)}</ul>
);
const Watched = () => (
  <ListGroup>
    <ListRow title="Harborline" meta="Greenhouse, 14 open roles" trailing={<Badge variant="success"><Check aria-hidden />1 match</Badge>} actions={<Button variant="ghost" size="icon-sm" aria-label="Stop watching Harborline"><Trash2 aria-hidden /></Button>} />
    <ListRow title="Fernwood Health" meta="Lever, 6 open roles" trailing="No matches" actions={<Button variant="ghost" size="icon-sm" aria-label="Stop watching Fernwood Health"><Trash2 aria-hidden /></Button>} />
  </ListGroup>
);
export const FindA = () => (
  <Shell active="Inbox">
    <InboxTop />
    <div className="flex max-w-(--container-prose) flex-col gap-6">
      <SettingsSection title="Search the web" description="Claude looks for openings that match your target titles and adds them to your Inbox.">
        <Queries />
        <div className="flex items-center justify-between gap-4 border-t border-border pt-4">
          <div className="text-sm"><p className="font-medium">About $0.35 to $0.65</p><Small>Your last 3 searches averaged {usd(each(FIND))}. <a href="#" className={link}>How this is worked out</a></Small></div>
          <Button><Search aria-hidden />Run 4 searches</Button>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-border pt-4">
          <div className="text-sm"><p className="font-medium">Search every weekday morning</p><Small>About {usd(22 * each(FIND))} a month at your current average.</Small></div>
          <Switch on={false} label="Search every weekday morning" />
        </div>
      </SettingsSection>
      <SettingsSection title="Watch companies" description="Checks their public job boards once a day. Uses no AI until a job matches your titles." actions={<Button variant="outline" size="sm"><Plus aria-hidden />Add company</Button>}><Watched /></SettingsSection>
      <p className="text-sm text-muted-foreground">Already pay for a bot? <a href="#" className={link}>Let it search for you</a></p>
    </div>
  </Shell>
);
const Way = ({ icon, title, cost, children, action }: { icon: React.ReactNode; title: string; cost: string; children: React.ReactNode; action: React.ReactNode }) => (
  <Card className="justify-between">
    <div className="flex flex-col gap-3">
      <span className="flex size-10 items-center justify-center rounded-md bg-primary-subtle text-primary-subtle-foreground [&_svg]:size-5">{icon}</span>
      <div className="flex flex-col gap-1"><CardTitle as="h2">{title}</CardTitle><CardDescription>{children}</CardDescription></div>
    </div>
    <div className="flex flex-col gap-3 border-t border-border pt-3"><p className="text-sm font-medium">{cost}</p><div>{action}</div></div>
  </Card>
);
export const FindB = () => (
  <Shell active="Inbox">
    <InboxTop />
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-3 gap-4">
        <Way icon={<Play aria-hidden />} title="Search now" cost="About $0.35 to $0.65" action={<Button>Run 4 searches</Button>}>Claude searches the web once for your target titles and adds what it finds to your Inbox.</Way>
        <Way icon={<CalendarClock aria-hidden />} title="Search every morning" cost={`About ${usd(22 * each(FIND))} a month`} action={<Button variant="outline">Set up</Button>}>The same search, every weekday, so new roles are waiting when you sit down.</Way>
        <Way icon={<Building2 aria-hidden />} title="Watch companies" cost="No AI until a job matches" action={<Button variant="outline">Add a company</Button>}>Checks the public job boards of companies you pick, once a day.</Way>
      </div>
      <div className="grid grid-cols-2 items-start gap-6">
        <section className="flex flex-col gap-2"><h2 className="text-sm font-medium">What gets searched</h2><Card padding="sm"><Queries /><a href="#" className={cn(link, "text-sm")}>Edit target titles</a></Card></section>
        <section className="flex flex-col gap-2"><h2 className="text-sm font-medium">Companies you watch</h2><Watched /></section>
      </div>
      <p className="text-sm text-muted-foreground">Already pay for a bot? <a href="#" className={link}>Let it search for you</a></p>
    </div>
  </Shell>
);

/* ---------- 4. Job page: company brief and people (slices 34 and 35) ---------- */
const JobHeader = () => (
  <PageHeader className="pb-4" breadcrumbs={[{ label: "Board", href: "#" }, { label: "Prospects" }, { label: "Harborline, Director of Product Design" }]} title="Harborline" description="Director of Product Design"
    actions={<><Button variant="outline">View posting<ExternalLink aria-hidden /></Button><Button variant="outline">Move to<ChevronDown aria-hidden /></Button><Button><Pencil aria-hidden />Edit</Button></>}
    meta={<div className="flex flex-wrap gap-2"><StatusBadge kind="fit" value="strong" /><Badge variant="tone-info">Remote</Badge><Badge>$185,000–$215,000</Badge></div>} />
);
const Source = ({ children }: { children: React.ReactNode }) => <a href="#" className="text-xs text-muted-foreground underline underline-offset-4">{children}</a>;
const FACTS = [["Stage", "Series C, $60M raised", "harborline.example, Mar 2026"], ["Size", "About 240 people", "Company page, Dec 2026"], ["Open roles", "14, 3 in design", "Greenhouse, today"], ["Layoffs", "Not found", ""]];
const Facts = ({ cols }: { cols: string }) => (
  <dl className={cn("grid gap-4", cols)}>{FACTS.map(([k, v, s]) => <div key={k} className="flex flex-col gap-1"><dt className="text-xs text-muted-foreground">{k}</dt><dd className={cn("text-sm font-medium", v === "Not found" && "font-normal text-muted-foreground")}>{v}</dd>{s && <dd><Source>{s}</Source></dd>}</div>)}</dl>
);
const About = () => <p className="text-sm">Harborline makes scheduling software for ports and freight terminals. It sells to terminal operators in North America and is expanding into Europe.</p>;
const News = () => (
  <ul className="flex flex-col gap-3 text-sm">
    <li className="flex flex-col gap-1"><span>Opened a Rotterdam office</span><Source>Freight Weekly, Oct 2026</Source></li>
    <li className="flex flex-col gap-1"><span>Hired its first Chief Product Officer</span><Source>harborline.example, Aug 2026</Source></li>
  </ul>
);
const BriefMeta = () => <div className="flex items-center gap-2"><Small>Researched Dec 28</Small><Button variant="ghost" size="sm"><RefreshCw aria-hidden />Refresh, about {usd(each(ROWS[6]))}</Button></div>;
const Wrong = () => <Muted>Not the right Harborline? <a href="#" className={link}>Choose another company</a></Muted>;
const People = () => (
  <ListGroup>
    <ListRow leading={<UserRound className="size-5" aria-hidden />} title="Priya Raman" meta="Senior Recruiter" trailing={<Badge variant="success"><Check aria-hidden />Named in posting</Badge>} actions={<><AskAIButton size="sm">Draft a message</AskAIButton><Button variant="outline" size="sm">Keep</Button></>}><Small>“Questions? Reach out to Priya Raman on our talent team.”</Small></ListRow>
    <ListRow leading={<UserRound className="size-5" aria-hidden />} title="VP of Design" meta="Name not given" trailing={<Badge variant="info">Role reports to</Badge>} actions={<Button variant="outline" size="sm">Search LinkedIn<ExternalLink aria-hidden /></Button>}><Small>“You&apos;ll report to the VP of Design.” Possibly the hiring manager.</Small></ListRow>
  </ListGroup>
);
const PeopleNote = () => <Small>Deckhand reads names from the posting and never guesses emails. LinkedIn opens in your own account, and you send any message yourself.</Small>;
const Chat = () => (
  <Card padding="none" className="gap-0">
    <div className="border-b border-border p-4"><h2 className="text-sm font-semibold">Discuss this role</h2><Small>Interview prep, offer analysis, fit questions</Small></div>
    <div className="flex flex-col items-start gap-2 p-4">{["Should I apply to this role?", "What should I highlight?", "What questions might they ask?"].map((p) => <PromptChip key={p}>{p}</PromptChip>)}</div>
    <div className="flex gap-2 border-t border-border p-3"><Input aria-label="Ask about this role" placeholder="Ask about this role…" /><Button>Send</Button></div>
  </Card>
);
const JobGrid = ({ children }: { children: React.ReactNode }) => <div className="grid grid-cols-5 items-start gap-6"><div className="col-span-3 flex min-w-0 flex-col gap-6">{children}</div><div className="col-span-2"><Chat /></div></div>;
const JOB_TABS = ["Overview", "Company", "People", "Resume and letter"];

export const JobTabsCompany = () => (
  <Shell active="Board"><JobHeader /><TabStrip tabs={JOB_TABS} active="Company" />
    <div className="pt-4"><JobGrid>
      <Card>
        <CardHeader className="items-center"><CardTitle as="h2">About Harborline</CardTitle><BriefMeta /></CardHeader>
        <CardContent className="gap-4"><AIInsight label="AI brief, from the sources below"><About /></AIInsight><Facts cols="grid-cols-2" /></CardContent>
      </Card>
      <Card><CardHeader><CardTitle as="h2">Recent news</CardTitle></CardHeader><News /></Card>
      <Wrong />
    </JobGrid></div>
  </Shell>
);
export const JobTabsPeople = () => (
  <Shell active="Board"><JobHeader /><TabStrip tabs={JOB_TABS} active="People" />
    <div className="flex flex-col gap-4 pt-4"><div className="flex items-center justify-between gap-4"><div><h2 className="text-base font-semibold">Possible contacts</h2><Muted>Who the posting mentions, and where to look for the rest.</Muted></div><Button variant="outline"><Plus aria-hidden />Add someone</Button></div><People /><PeopleNote /></div>
  </Shell>
);
export const JobStack = () => (
  <Shell active="Board"><JobHeader />
    <Card className="mb-6"><Facts cols="grid-cols-4" /></Card>
    <JobGrid>
      <AIInsight label="AI summary">Lead a team of six designers on Harborline&apos;s terminal scheduling product, reporting to the VP of Design.</AIInsight>
      <Card><CardHeader className="items-center"><CardTitle as="h2">About Harborline</CardTitle><BriefMeta /></CardHeader><AIInsight label="AI brief, from the sources below"><About /></AIInsight><News /><Wrong /></Card>
      <section className="flex flex-col gap-2"><h2 className="text-base font-semibold">Possible contacts</h2>
        <Card padding="none" className="gap-0">
          <div className="flex flex-col gap-2 border-b border-border p-4 text-sm"><div className="flex items-center justify-between gap-3"><p><span className="font-medium">Priya Raman</span> <span className="text-muted-foreground">Senior Recruiter</span></p><Badge variant="success"><Check aria-hidden />Named in posting</Badge></div><div className="flex gap-2"><AskAIButton size="sm">Draft a message</AskAIButton><Button variant="outline" size="sm">Keep</Button></div></div>
          <div className="flex flex-col gap-2 p-4 text-sm"><div className="flex items-center justify-between gap-3"><p><span className="font-medium">VP of Design</span> <span className="text-muted-foreground">Name not given</span></p><Badge variant="info">Role reports to</Badge></div><div><Button variant="outline" size="sm">Search LinkedIn<ExternalLink aria-hidden /></Button></div></div>
        </Card><PeopleNote /></section>
      <Card><CardHeader><CardTitle as="h2">Notes</CardTitle></CardHeader><p className="text-sm">Remote in the US, quarterly travel. Team of six. Needs 8+ years and experience managing managers.</p></Card>
    </JobGrid>
  </Shell>
);

/* ---------- 5. Retired model warning (slice 29) ---------- */
export const RetiredA = () => (
  <Shell active="Board">
    <div className="mb-6 flex items-center gap-3 rounded-md bg-warning-subtle p-3 text-sm text-warning-subtle-foreground"><AlertTriangle className="size-4 shrink-0" aria-hidden /><p className="flex-1"><span className="font-semibold">Your AI model shuts down January 14.</span> Switch from GPT-4o to GPT-6 Luna to keep scores and letters working.</p><Button size="sm">Switch model</Button><Button variant="ghost" size="sm">Remind me later</Button></div>
    <PageHeader title="Board" description="Every role you're tracking, by stage." />
    <ListGroup><ListRow title="Harborline" meta="Director of Product Design" trailing={<StatusBadge kind="fit" value="strong" />} /><ListRow title="Fernwood Health" meta="Design Director" trailing={<StatusBadge kind="status" value="applied" />} /></ListGroup>
  </Shell>
);
export const RetiredB = () => (
  <Shell active="Board"><JobHeader />
    <Card className="max-w-(--container-prose)">
      <CardHeader><CardTitle as="h2">Resume and letter</CardTitle></CardHeader>
      <Notice tone="warning" title="GPT-4o shut down on January 14"><p>Deckhand can&apos;t write this letter until you switch. GPT-6 Luna works with the key you already have.</p><div className="flex gap-2 pt-2"><Button size="sm">Switch and write the letter</Button><Button variant="outline" size="sm">See other models</Button></div></Notice>
      <div className="flex gap-2"><AskAIButton disabled>Write cover letter</AskAIButton><Button variant="outline" disabled><FileText aria-hidden />Tailor resume</Button></div>
    </Card>
  </Shell>
);
