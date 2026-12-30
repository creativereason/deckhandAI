// Server-only: claims, scoring attempts, refused adds and per-bot counts, in Supabase
// (migration 20261231110000_agent_work.sql). Anything that must not race, or must hold
// across server instances, is one database function call.
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase";

export const WORK_KINDS = ["summary", "score"] as const;
export type WorkKind = (typeof WORK_KINDS)[number];
export const CLAIM_MINUTES = 30;

export interface Claim {
  jobId: string;
  kind: WorkKind;
  agentId: string;
  expiresAt: string;
  /** Every bot that claimed this and hasn't saved or released it, the holder included. */
  claimers: string[];
}

export type Reservation = "ok" | "limit" | "busy" | "claimed";

export interface AgentActivity {
  agentId: string;
  added: number;
  kept: number;
  scored: number;
  refused: number;
}

export interface AgentWorkStore {
  /** The claim's expiry, or undefined when another bot holds it. */
  claim(jobId: string, kind: WorkKind, agentId: string): Promise<string | undefined>;
  release(jobId: string, kind: WorkKind, agentId: string): Promise<void>;
  /** With a job id: its claims, expired ones included. Without: the live claims on every job. */
  claims(jobId?: string): Promise<Claim[]>;
  /** Counts a scoring attempt, unless the bot is at its limit or the job is taken. */
  reserveScore(agentId: string, jobId: string, limit: number): Promise<Reservation>;
  recordRefusal(agentId: string): Promise<void>;
  activity(since: string): Promise<AgentActivity[]>;
}

/** The migration hasn't run on this database. */
export class WorkNotSetUp extends Error {
  constructor() {
    super("Your database needs an update before bots can share work. Apply the migration 20261231110000_agent_work.sql, then try again.");
  }
}

// PostgREST's and Postgres' codes for a missing table or function.
const MISSING = new Set(["PGRST202", "PGRST205", "42P01", "42883"]);

interface DbError {
  code?: string;
  message: string;
}

function read<T>({ data, error }: { data: unknown; error: DbError | null }, action: string): T {
  if (!error) return data as T;
  if (MISSING.has(error.code ?? "")) throw new WorkNotSetUp();
  throw new Error(`Supabase ${action} failed: ${error.message}`);
}

interface ClaimRow {
  job_id: string;
  kind: WorkKind;
  agent_id: string;
  expires_at: string;
  claimers: string[];
}

const toClaim = (row: ClaimRow): Claim => ({
  jobId: row.job_id,
  kind: row.kind,
  agentId: row.agent_id,
  expiresAt: row.expires_at,
  claimers: row.claimers,
});

type ActivityRow = { agent_id: string } & Record<"added" | "kept" | "scored" | "refused", number | string>;

const toActivity = (row: ActivityRow): AgentActivity => ({
  agentId: row.agent_id,
  added: Number(row.added),
  kept: Number(row.kept),
  scored: Number(row.scored),
  refused: Number(row.refused),
});

export function createAgentWorkStore(client: SupabaseClient): AgentWorkStore {
  return {
    async claim(jobId, kind, agentId) {
      const args = { p_job: jobId, p_kind: kind, p_agent: agentId, p_minutes: CLAIM_MINUTES };
      return read<string | null>(await client.rpc("claim_agent_work", args), "claim") ?? undefined;
    },
    async release(jobId, kind, agentId) {
      read(await client.rpc("release_agent_work", { p_job: jobId, p_kind: kind, p_agent: agentId }), "release");
    },
    async claims(jobId) {
      const table = client.from("agent_claims").select("job_id, kind, agent_id, expires_at, claimers");
      const query = jobId ? table.eq("job_id", jobId) : table.gt("expires_at", new Date().toISOString()).limit(1000);
      return read<ClaimRow[]>(await query, "claims").map(toClaim);
    },
    async reserveScore(agentId, jobId, limit) {
      return read<Reservation>(await client.rpc("reserve_agent_score", { p_agent: agentId, p_job: jobId, p_limit: limit }), "reserve");
    },
    async recordRefusal(agentId) {
      read(await client.from("agent_refused_adds").insert({ agent_id: agentId, count: 1 }), "record");
    },
    async activity(since) {
      return read<ActivityRow[]>(await client.rpc("agent_activity", { p_since: since }), "activity").map(toActivity);
    },
  };
}

export const agentWorkStore = (): AgentWorkStore => createAgentWorkStore(getSupabase());
