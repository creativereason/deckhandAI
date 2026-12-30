// Pure rules behind the AI & bots > Bots page, kept out of the component so they can be tested alone.
import { AGENT_SCOPES, type AgentScope } from "@/lib/agent-scopes";

/**
 * Grants or removes one scope. The result is always in AGENT_SCOPES order so the checklist
 * and the PATCH body are stable, and never empty: the server refuses an agent with no scopes.
 */
export function toggleScope(scopes: readonly AgentScope[], scope: AgentScope): AgentScope[] {
  const next = new Set(scopes);
  if (next.has(scope)) next.delete(scope);
  else next.add(scope);
  if (next.size === 0) return [...scopes];
  return AGENT_SCOPES.filter((s) => next.has(s));
}

/** The one line a person pastes to connect Claude Code to this deckhand with a new key. */
export function mcpAddCommand(origin: string, key: string): string {
  return `claude mcp add --transport http deckhand ${origin}/api/mcp --header "Authorization: Bearer ${key}"`;
}

/** What each permission allows, in the words shown beside its checkbox. */
export const SCOPE_DESCRIPTIONS: Record<AgentScope, string> = {
  "jobs:read": "See the jobs you track and check for duplicates",
  "jobs:add_pending": "Find jobs and add them to your Inbox",
  "jobs:edit": "Edit a job's link, notes, summary and fit",
  "jobs:triage": "Move jobs between sections, including out of your Inbox",
  "jobs:evaluate": "Score jobs (not available yet)",
  "jobs:check_url": "Check if a posting is still open (not available yet)",
  "jobs:archive": "Archive jobs, which takes them off your board",
  "profile:read_targets": "Read your target titles, pay floor and location",
};

/** The same, short enough for a label in the bot list. */
export const SCOPE_LABELS: Record<AgentScope, string> = {
  "jobs:read": "See jobs",
  "jobs:add_pending": "Add to Inbox",
  "jobs:edit": "Edit jobs",
  "jobs:triage": "Move jobs",
  "jobs:evaluate": "Score jobs",
  "jobs:check_url": "Check links",
  "jobs:archive": "Archive jobs",
  "profile:read_targets": "Read targets",
};

// No tool uses these yet, so they aren't offered.
const RESERVED: readonly AgentScope[] = ["jobs:evaluate", "jobs:check_url"];

/** The permissions to show: the ones that do something, plus any the bot already holds. */
export function offeredScopes(held: readonly AgentScope[]): AgentScope[] {
  return AGENT_SCOPES.filter((s) => !RESERVED.includes(s) || held.includes(s));
}

const FIND_JOBS: readonly AgentScope[] = ["jobs:read", "jobs:add_pending", "profile:read_targets"];

/** Ticked when the Add a bot form opens. */
export const NEW_BOT_SCOPES = FIND_JOBS;

/** One-click starting points for a new bot. The checklist stays available to fine-tune them. */
export const SCOPE_PRESETS: ReadonlyArray<{ label: string; hint: string; scopes: readonly AgentScope[] }> = [
  { label: "Look only", hint: "Sees jobs, changes nothing", scopes: ["jobs:read"] },
  { label: "Find jobs", hint: "Reads your targets and adds to your Inbox", scopes: FIND_JOBS },
  { label: "Find and sort", hint: "Also edits and moves jobs", scopes: [...FIND_JOBS, "jobs:edit", "jobs:triage"] },
];
