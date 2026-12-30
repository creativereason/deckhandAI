import type { AgentWorkStore, Claim, Reservation } from "@/lib/agent-work-store";

/** In-memory version of the claim, score-attempt and refusal tables, with the rules the SQL functions apply. */
export function fakeAgentWorkStore() {
  const claims = new Map<string, Claim>();
  const attempts: { agentId: string; jobId: string }[] = [];
  const refusals: string[] = [];
  const key = (jobId: string, kind: string) => `${jobId}:${kind}`;
  const live = (claim: Claim) => Date.parse(claim.expiresAt) > Date.now();

  const store: AgentWorkStore = {
    async claim(jobId, kind, agentId) {
      const held = claims.get(key(jobId, kind));
      if (held && live(held) && held.agentId !== agentId) return undefined;
      const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString();
      const claimers = [...(held?.claimers ?? []).filter((id) => id !== agentId), agentId];
      claims.set(key(jobId, kind), { jobId, kind, agentId, expiresAt, claimers });
      return expiresAt;
    },
    async release(jobId, kind, agentId) {
      const held = claims.get(key(jobId, kind));
      if (!held) return;
      if (held.agentId === agentId) held.expiresAt = new Date(0).toISOString();
      held.claimers = held.claimers.filter((id) => id !== agentId);
    },
    claims: async (jobId) => [...claims.values()].filter((c) => (jobId ? c.jobId === jobId : live(c))),
    async reserveScore(agentId, jobId, limit): Promise<Reservation> {
      const held = claims.get(key(jobId, "score"));
      if (held && live(held) && held.agentId !== agentId) return "claimed";
      if (attempts.some((a) => a.jobId === jobId)) return "busy";
      if (attempts.filter((a) => a.agentId === agentId).length >= limit) return "limit";
      attempts.push({ agentId, jobId });
      return "ok";
    },
    recordRefusal: async (agentId) => void refusals.push(agentId),
    activity: async () => [],
  };
  const expire = (jobId: string, kind: string) => void (claims.get(key(jobId, kind))!.expiresAt = new Date(0).toISOString());
  return { store, claims, attempts, refusals, expire };
}
