"use client";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { useJson } from "@/components/ai-page/use-json";
import { currentModel } from "@/components/ai-page/current-model";
import { aboutText, plural } from "@/components/ai-page/money";
import type { UsageHistoryReply, UsageReply } from "@/components/ai-page/usage-types";
import { modelsFor } from "@/lib/ai-models";
import type { AiConfig } from "@/lib/config";
import type { AgentRecord } from "@/lib/agents";
import { botStatus, type BotStatus } from "@/lib/bot-status";
import { cn } from "@/lib/utils";

interface Summary {
  value: string;
  note?: string;
  action?: { label: string; href: string };
}

const LOADING: Summary = { value: "Loading…" };
const FAILED: Summary = { value: "Couldn't load", note: "Reload the page to try again." };
/** What /api/agents answers on an install that can't have bots. */
const NO_AGENTS_HERE = 409;

function SummaryCard({ title, value, note, action }: Summary & { title: string }) {
  return (
    <Card className="justify-between">
      <div className="flex flex-col gap-1">
        <h3 className="text-sm text-muted-foreground">{title}</h3>
        <p className="text-lg font-semibold">{value}</p>
        {note && <p className="text-sm text-muted-foreground">{note}</p>}
      </div>
      {action && <Link href={action.href} className="self-start text-sm font-medium underline underline-offset-4">{action.label}</Link>}
    </Card>
  );
}

const STATUS_ORDER: BotStatus[] = ["working", "quiet", "unused"];
const STATUS_WORDS: Record<BotStatus, string> = { working: "working", quiet: "quiet", unused: "not used yet" };

/** "2 working, 1 quiet": only the states that have bots in them. */
function statusLine(statuses: BotStatus[]): string {
  return STATUS_ORDER.map((s) => ({ s, n: statuses.filter((x) => x === s).length }))
    .filter(({ n }) => n > 0)
    .map(({ s, n }) => `${n} ${STATUS_WORDS[s]}`)
    .join(", ");
}

function botSummary(agents: AgentRecord[], now: Date): Summary {
  const active = agents.filter((a) => a.revokedAt === null);
  if (active.length === 0) {
    return { value: "No bots yet", note: "Add one and it can find jobs for you.", action: { label: "Add a bot", href: "/ai/bots" } };
  }
  const statuses = active.map((a) => botStatus(a.lastUsedAt, now));
  return { value: statusLine(statuses), note: active.map((a) => a.name).join(", "), action: { label: "Manage bots", href: "/ai/bots" } };
}

function useBotSummary(): Summary {
  const loaded = useJson<{ agents: AgentRecord[] }>("/api/agents");
  if (loaded.state === "loading") return LOADING;
  if (loaded.state === "ready") return botSummary(loaded.data.agents, new Date());
  if (loaded.status === NO_AGENTS_HERE) return { value: "Not available here", note: "Bots need Supabase to store their keys." };
  return FAILED;
}

type KeyConfig = { ai_key_configured?: boolean; ai_effective?: AiConfig };

function keySummary({ ai_key_configured, ai_effective }: KeyConfig): Summary {
  const { provider, model: id } = currentModel(ai_effective);
  if (!ai_key_configured && provider !== "ollama") {
    return { value: "No key yet", note: "Add one for scoring, resumes, letters and Ask Deckhand.", action: { label: "Add a key", href: "/ai/setup" } };
  }
  const label = modelsFor(provider).find((m) => m.id === id)?.label ?? id;
  return { value: label, note: "Used for scoring, resumes, letters and Ask Deckhand.", action: { label: "Change setup", href: "/ai/setup" } };
}

function useKeySummary(): Summary {
  const loaded = useJson<KeyConfig>("/api/config");
  if (loaded.state === "loading") return LOADING;
  return loaded.state === "ready" ? keySummary(loaded.data) : FAILED;
}

function costSummary({ month, estimate }: UsageHistoryReply): Summary | null {
  const used = month.features.length > 0;
  if (!used && !estimate) return null;
  const note = month.unpricedCalls > 0
    ? `Not counted: ${plural(month.unpricedCalls, "request")} with no known price.`
    : "An estimate. Your bots' plans are separate.";
  return { value: used ? aboutText(month.costUsd) : "Nothing used yet", note, action: { label: "See usage and cost", href: "/ai/usage" } };
}

/** Says nothing until there is history to report. */
function useCostSummary(): Summary | null {
  const loaded = useJson<UsageReply>("/api/usage");
  return loaded.state === "ready" && loaded.data.available ? costSummary(loaded.data) : null;
}

export default function OverviewCards() {
  const cost = useCostSummary();
  const bots = useBotSummary();
  const key = useKeySummary();
  return (
    <div className={cn("grid gap-6 @lg:grid-cols-2", cost && "@5xl:grid-cols-3")}>
      <SummaryCard title="Bots" {...bots} />
      {cost && <SummaryCard title="Deckhand's AI this month" {...cost} />}
      <SummaryCard title="AI key" {...key} />
    </div>
  );
}
