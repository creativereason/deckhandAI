"use client";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cardVariants } from "@/components/ui/card";
import BotStatusBadge from "@/components/ai-page/BotStatusBadge";
import type { ActivityView } from "@/components/ai-page/bot-activity-view";
import { quietNote, weekText } from "@/components/ai-page/bot-copy";
import type { BotCounts } from "@/components/ai-page/bot-activity-types";
import { botStatus, checkInText, daysSince, type BotStatus } from "@/lib/bot-status";
import type { AgentRecord } from "@/lib/agents";
import { cn } from "@/lib/utils";

const CELL_LABEL = "block text-xs text-muted-foreground @3xl:sr-only";
const LIST_GRID = "@3xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,2fr)_8rem_1.25rem] @3xl:gap-6";

interface BotTeamListProps {
  agents: AgentRecord[];
  activity: ActivityView;
  onOpen: (id: string) => void;
}

/** The "This week" cell says what it knows. Unknown is never shown as zero. */
function weekCell(activity: ActivityView, agentId: string): string {
  if (activity.state === "loading") return "Loading…";
  if (activity.state === "unavailable") return "Not available";
  const counts: BotCounts | undefined = activity.bots.find((b) => b.agentId === agentId)?.week;
  return counts ? weekText(counts) : "Not available";
}

interface BotRowProps {
  agent: AgentRecord;
  status: BotStatus;
  now: Date;
  week: string;
  onOpen: () => void;
}

function BotRow({ agent, status, now, week, onOpen }: BotRowProps) {
  const revoked = agent.revokedAt !== null;
  return (
    <li>
      <button type="button" onClick={onOpen} aria-label={`Open ${agent.name}`} className={cn(cardVariants({ variant: "interactive" }), "group relative grid w-full gap-2 pr-12 text-left @md:grid-cols-2 @3xl:items-center @3xl:pr-4", LIST_GRID)}>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-base font-semibold break-words underline-offset-4 group-hover:underline">{agent.name}</span>
          <code className="font-mono text-xs text-muted-foreground">{agent.keyPrefix}…</code>
        </div>
        {!revoked && <p className="text-sm"><span className={CELL_LABEL}>Last check-in</span><span className="block">{checkInText(agent.lastUsedAt, now)}</span></p>}
        {!revoked && <p className="text-sm"><span className={CELL_LABEL}>This week</span><span className="block">{week}</span></p>}
        <div className="@3xl:col-start-4"><span className="sr-only">Status</span>{revoked ? <Badge variant="danger">Revoked</Badge> : <BotStatusBadge status={status} />}</div>
        <ChevronRight aria-hidden className="absolute top-4 right-4 size-5 text-muted-foreground transition-transform duration-(--duration-fast) group-hover:translate-x-1 group-hover:text-foreground @3xl:static" />
      </button>
    </li>
  );
}

interface QuietBot {
  agent: AgentRecord;
  days: number;
}

function QuietNotes({ quiet, othersWorking }: { quiet: QuietBot[]; othersWorking: boolean }) {
  return (
    <>
      {quiet.map(({ agent, days }) => <p key={agent.id} className="text-sm text-muted-foreground">{quietNote(agent.name, days, othersWorking)}</p>)}
    </>
  );
}

export default function BotTeamList({ agents, activity, onOpen }: BotTeamListProps) {
  const now = new Date();
  const statusOf = new Map(agents.map((a) => [a.id, botStatus(a.lastUsedAt, now)]));
  const active = agents.filter((a) => a.revokedAt === null);
  const quiet = active
    .filter((a) => statusOf.get(a.id) === "quiet")
    .map((agent) => ({ agent, days: daysSince(agent.lastUsedAt, now) ?? 0 }));
  const activeFirst = [...active, ...agents.filter((a) => a.revokedAt !== null)];
  const othersWorking = active.some((a) => statusOf.get(a.id) === "working");
  return (
    <>
      <div data-testid="bot-list-heading" aria-hidden="true" className={`hidden border border-transparent px-4 text-xs font-medium text-muted-foreground @3xl:grid ${LIST_GRID}`}>
        <span>Bot</span>
        <span>Last check-in</span>
        <span>This week</span>
        <span>Status</span>
      </div>
      <ul className="flex flex-col gap-3">
        {activeFirst.map((agent) => (
          <BotRow
            key={agent.id}
            agent={agent}
            status={statusOf.get(agent.id) ?? "unused"}
            now={now}
            week={weekCell(activity, agent.id)}
            onOpen={() => onOpen(agent.id)}
          />
        ))}
      </ul>
      <QuietNotes quiet={quiet} othersWorking={othersWorking} />
    </>
  );
}
