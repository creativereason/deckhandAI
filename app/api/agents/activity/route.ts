import { NextResponse } from "next/server";
import { botActivity } from "@/lib/agent-activity";
import { agentAdminStore, agentErrorResponse } from "@/lib/agent-admin";
import { agentWorkStore } from "@/lib/agent-work-store";
import { jobRepository } from "@/lib/jobs-repository";

export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await agentAdminStore();
  if ("response" in guard) return guard.response;
  try {
    return NextResponse.json(await botActivity({ repo: jobRepository(), agents: guard.value, work: agentWorkStore() }));
  } catch (err) {
    return agentErrorResponse(err);
  }
}
