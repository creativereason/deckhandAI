import { NextResponse } from "next/server";
import { withAgent } from "@/lib/agent-auth";
import { claimWorkOp } from "@/lib/agent-work";
import { agentWorkStore } from "@/lib/agent-work-store";

export const dynamic = "force-dynamic";

export const POST = withAgent("jobs:edit", async (req, { agent, repo }) => {
  const caller = { agentId: agent.id, scopes: agent.scopes, work: agentWorkStore() };
  const { status, body } = await claimWorkOp(repo, caller, await req.json().catch(() => undefined));
  return NextResponse.json(body, { status });
});
