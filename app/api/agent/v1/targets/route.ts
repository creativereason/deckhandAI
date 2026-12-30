import { NextResponse } from "next/server";
import { getTargetsOp } from "@/lib/agent-targets";
import { withAgent } from "@/lib/agent-auth";

export const dynamic = "force-dynamic";

export const GET = withAgent("profile:read_targets", async () => {
  const { status, body } = await getTargetsOp();
  return NextResponse.json(body, { status });
});
