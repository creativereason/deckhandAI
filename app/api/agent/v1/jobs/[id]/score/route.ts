import { NextResponse } from "next/server";
import { withAgent } from "@/lib/agent-auth";
import { scoreJobOp } from "@/lib/agent-score";
import { agentWorkStore } from "@/lib/agent-work-store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = withAgent<{ id: string }>("jobs:evaluate", async (_req, { agent, repo, params }) => {
  const { status, body } = await scoreJobOp(repo, { agentId: agent.id, work: agentWorkStore() }, params.id);
  return NextResponse.json(body, { status });
});
