import { NextResponse } from "next/server";
import { withAgent } from "@/lib/agent-auth";
import { waitingWorkOp } from "@/lib/agent-work";
import { agentWorkStore } from "@/lib/agent-work-store";

export const dynamic = "force-dynamic";

export const GET = withAgent("jobs:edit", async (req, { agent, repo }) => {
  const caller = { agentId: agent.id, scopes: agent.scopes, work: agentWorkStore() };
  const { status, body } = await waitingWorkOp(repo, caller, Object.fromEntries(req.nextUrl.searchParams));
  return NextResponse.json(body, { status });
});
