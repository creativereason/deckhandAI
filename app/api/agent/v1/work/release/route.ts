import { NextResponse } from "next/server";
import { withAgent } from "@/lib/agent-auth";
import { releaseWorkOp } from "@/lib/agent-work";
import { agentWorkStore } from "@/lib/agent-work-store";

export const dynamic = "force-dynamic";

export const POST = withAgent("jobs:edit", async (req, { agent }) => {
  const caller = { agentId: agent.id, scopes: agent.scopes, work: agentWorkStore() };
  const { status, body } = await releaseWorkOp(caller, await req.json().catch(() => undefined));
  return NextResponse.json(body, { status });
});
