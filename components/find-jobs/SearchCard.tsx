"use client";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { Notice, SettingsSection } from "@/components/settings/SettingsSection";
import { searchPriceLabel } from "@/lib/ai-models";
import { PROVIDERS } from "@/lib/ai-providers";
import { SEARCH_NAMES, type OwnSearch } from "@/lib/search-source";
import type { JobSearchPlan } from "@/lib/job-search";
import DailySearch from "@/components/find-jobs/DailySearch";
import { useRunJobSearch, type RunState, type RunSummary } from "@/components/find-jobs/use-job-search";
import { useAiChoices } from "@/components/use-ai-choices";
import { runsByItself } from "@/lib/ai-features";

const linkClass = "font-medium text-foreground underline underline-offset-4";

function providerName(provider: string): string {
  const label = PROVIDERS.find((p) => p.value === provider)?.label ?? provider;
  return label.split(" (")[0];
}

const plural = (n: number, word: string, many = `${word}s`) => `${n.toLocaleString()} ${n === 1 ? word : many}`;
const searches = (n: number) => plural(n, "search", "searches");
const webSearches = (n: number) => plural(n, "web search", "web searches");

function sourceLine(plan: JobSearchPlan): string {
  if (plan.source === "brave") return `Brave searches the web, then your ${providerName(plan.provider)} key picks out the openings for your inbox.`;
  if (!plan.source) return "Deckhand searches the web from your target titles and adds new openings to your inbox.";
  const { company, ai } = SEARCH_NAMES[plan.source];
  return `${ai} searches the web with your ${company} key and adds new openings to your inbox.`;
}

function Blocker({ plan }: { plan: JobSearchPlan }): ReactNode {
  if (!plan.source && plan.pickModel) return (
    <Notice tone="warning" title="This model can't search the web">
      <p>Pick {plan.pickModel} in <Link href="/ai/setup" className={linkClass}>AI &amp; bots &gt; Setup</Link> to search from Deckhand, or use your own bot below.</p>
    </Notice>
  );
  if (!plan.source) return (
    <Notice tone="warning" title={`Deckhand can't search with ${providerName(plan.provider)} yet`}>
      <p>Searching from Deckhand works with an Anthropic, OpenAI or Grok key, or with any provider once <code>BRAVE_SEARCH_API_KEY</code> is set. Change keys in <Link href="/ai/setup" className={linkClass}>AI &amp; bots &gt; Setup</Link>, or use your own bot below.</p>
    </Notice>
  );
  if (plan.passes.length === 0) return (
    <Notice tone="warning" title="Nothing to search for yet">
      <p>Add target titles under <Link href="/settings" className={linkClass}>Settings &gt; Job preferences</Link> so Deckhand knows what to look for.</p>
    </Notice>
  );
  if (plan.needsKey) return (
    <Notice tone="warning" title="Add an AI key first">
      <p>Searches run on your own key. Add one in <Link href="/ai/setup" className={linkClass}>AI &amp; bots &gt; Setup</Link>.</p>
    </Notice>
  );
  return null;
}

function searchLimit(source: OwnSearch, perRequest: number, most: number): string {
  const { ai } = SEARCH_NAMES[source];
  // xAI limits rounds of searching, not the number of searches.
  if (source === "grok") return `${ai} is asked to keep to ${perRequest} web searches per request, about ${webSearches(most)} for this run. It can go over.`;
  return `${ai} runs up to ${perRequest} web searches per request, so this run can use up to ${webSearches(most)}.`;
}

function OwnSearchCost({ source, plan }: { source: OwnSearch; plan: JobSearchPlan }) {
  const { company, ai } = SEARCH_NAMES[source];
  return (
    <>
      <p>Each search is one request to {company} on your API key. {searchLimit(source, plan.searchesPerQuery, plan.passes.length * plan.searchesPerQuery)}</p>
      <p>{company} charges {searchPriceLabel(source)}. The pages {ai} reads also count as input tokens, often several thousand per web search, at your model&apos;s rate.</p>
    </>
  );
}

function CostNote({ plan, scoresByItself }: { plan: JobSearchPlan; scoresByItself: boolean }) {
  return (
    <Notice title="What this costs">
      {plan.source && plan.source !== "brave" ? <OwnSearchCost source={plan.source} plan={plan} /> : (
        <p>Brave charges {searchPriceLabel("brave")}. Your {providerName(plan.provider)} key then reads the results, usually under 5,000 tokens per search.</p>
      )}
      {scoresByItself && <p>New jobs are scored when you open the inbox, which uses a few more tokens.</p>}
      <p>To skip these costs, use your own bot instead.</p>
    </Notice>
  );
}

function QueryList({ plan }: { plan: JobSearchPlan }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">{searches(plan.passes.length)} from your targets</h3>
      <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
        {plan.passes.map((pass) => <li key={pass.query}><code className="font-mono text-xs">{pass.query}</code></li>)}
      </ul>
    </div>
  );
}

function usageLine(summary: RunSummary): string {
  const tokens = summary.tokens > 0 ? ` and ${plural(summary.tokens, "token")}` : "";
  return `Used ${webSearches(summary.searches)}${tokens}.`;
}

function Summary({ summary }: { summary: RunSummary }) {
  const known = summary.found - summary.added;
  return (
    <div className="flex flex-col gap-1 text-sm">
      <p className="font-medium">{summary.added > 0 ? `Added ${plural(summary.added, "new job")} to your inbox.` : "No new jobs this time."}</p>
      {known > 0 && <p className="text-muted-foreground">{plural(known, "listing")} {known === 1 ? "was" : "were"} already on your board.</p>}
      <p className="text-muted-foreground">{usageLine(summary)}</p>
      {summary.errors.map((e) => <p key={e} className="text-muted-foreground">{e}</p>)}
      {summary.added > 0 && <Link href="/?view=inbox" className={linkClass}>Open your inbox</Link>}
    </div>
  );
}

function RunStatus({ state }: { state: RunState }) {
  return (
    <div aria-live="polite" className="flex flex-col gap-3">
      {state.status === "running" && <p className="text-sm">Searching {state.current} of {state.total}: <code className="font-mono text-xs">{state.query}</code></p>}
      {state.status === "failed" && <Notice tone="warning" title="The search stopped"><p>{state.error}</p></Notice>}
      {(state.status === "done" || state.status === "failed") && <Summary summary={state.summary} />}
    </div>
  );
}

function RunButton({ plan, state, run }: { plan: JobSearchPlan; state: RunState; run: () => void }) {
  const running = state.status === "running";
  return (
    <div className="flex justify-end">
      <Button onClick={run} loading={running} disabled={running}>{running ? "Searching" : `Run ${searches(plan.passes.length)}`}</Button>
    </div>
  );
}

const canRun = (plan: JobSearchPlan) => !!plan.source && plan.passes.length > 0 && !plan.needsKey;

/** Starts one run as soon as the plan can run, for a person who said yes to a first search in setup. */
function useAutoRun(plan: JobSearchPlan | null, autoRun: boolean, run: () => Promise<void>) {
  const started = useRef(false);
  useEffect(() => {
    if (!autoRun || started.current || !plan || !canRun(plan)) return;
    started.current = true;
    void run();
  }, [autoRun, plan, run]);
}

export function SearchCard({ plan, failed, autoRun = false }: { plan: JobSearchPlan | null; failed: boolean; autoRun?: boolean }) {
  const { state, run } = useRunJobSearch(plan);
  const scoresByItself = runsByItself(useAiChoices() ?? {}, "score");
  useAutoRun(plan, autoRun, run);
  if (failed) return <SettingsSection title="Search from Deckhand"><ErrorState compact description="Deckhand couldn't load your searches. Reload the page to try again." /></SettingsSection>;
  if (!plan) return <SettingsSection title="Search from Deckhand"><LoadingState compact label="Loading searches" /></SettingsSection>;
  const blocker = Blocker({ plan });
  return (
    <SettingsSection title="Search from Deckhand" description={sourceLine(plan)}>
      {blocker ?? <><QueryList plan={plan} /><CostNote plan={plan} scoresByItself={scoresByItself} /></>}
      <RunStatus state={state} />
      {!blocker && <RunButton plan={plan} state={state} run={() => void run()} />}
      <DailySearch ready={!blocker} />
    </SettingsSection>
  );
}
