import { NextResponse } from "next/server";
import { checkDuplicatesOp } from "@/lib/agent-job-ops";
import { withAgent } from "@/lib/agent-auth";

export const dynamic = "force-dynamic";

export const POST = withAgent("jobs:read", async (req, { repo }) => {
  const { status, body } = await checkDuplicatesOp(repo, await req.json().catch(() => undefined));
  return NextResponse.json(body, { status });
});
