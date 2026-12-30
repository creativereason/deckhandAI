import { NextResponse } from "next/server";
import { addJobOp, listJobsOp } from "@/lib/agent-job-ops";
import { withAgent } from "@/lib/agent-auth";
import { agentWorkStore } from "@/lib/agent-work-store";

export const dynamic = "force-dynamic";

const send = ({ status, body }: { status: number; body: Record<string, unknown> }) => NextResponse.json(body, { status });

export const GET = withAgent("jobs:read", async (req, { repo }) =>
  send(await listJobsOp(repo, Object.fromEntries(req.nextUrl.searchParams))),
);

export const POST = withAgent("jobs:add_pending", async (req, { agent, repo }) => {
  const caller = { agentId: agent.id, scopes: agent.scopes, work: agentWorkStore() };
  return send(await addJobOp(repo, await req.json().catch(() => undefined), caller));
});
