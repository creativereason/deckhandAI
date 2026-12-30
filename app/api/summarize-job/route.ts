import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { readConfig } from "@/lib/config-repository";
import { generateAiSummary } from "@/lib/job-summary-server";
import { hasAiKey } from "@/lib/ai-key";
import { refuseIfOff } from "@/lib/ai-feature-gate";

export const dynamic = "force-dynamic";

const SummarizeRequestSchema = z.object({
  company: z.string().min(1),
  role: z.string().min(1),
  salary: z.string().optional(),
  notes: z.string().optional(),
});

async function isAuthenticated(): Promise<boolean> {
  if (process.env.DEMO_MODE === "true") return true;
  const session = await getSession();
  return session.authenticated === true;
}

/** Whether Regenerate can produce anything. The button is hidden when this says no. */
export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (await refuseIfOff("summary")) return NextResponse.json({ configured: false });
  const config = await readConfig();
  const configured =
    (await hasAiKey()) ||
    process.env.AI_PROVIDER === "ollama" ||
    config.ai?.provider === "ollama";
  return NextResponse.json({ configured });
}

export async function POST(req: NextRequest) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = SummarizeRequestSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const refusal = await refuseIfOff("summary");
  if (refusal) return refusal;

  const aiSummary = await generateAiSummary(parsed.data, { asked: true });
  return NextResponse.json({ aiSummary });
}
