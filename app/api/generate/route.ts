import { NextRequest, NextResponse } from "next/server";
import { readConfig } from "@/lib/config-repository";
import { readDataFile } from "@/lib/data-store";
import { missingKeyMessage, streamGenerate } from "@/lib/model";
import { buildSystemPrompt, buildUserPrompt } from "@/lib/prompts";
import { fetchJdText } from "@/lib/fetch-jd";
import type { GenerationType, JobContext } from "@/lib/prompts";
import type { Profile } from "@/lib/profile";
import { hasAiKey } from "@/lib/ai-key";
import { refuseIfOff } from "@/lib/ai-feature-gate";

async function readProfile(): Promise<Profile> {
  try {
    const raw = await readDataFile("data/profile.json");
    return JSON.parse(raw) as Profile;
  } catch {
    return {};
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({})) as {
    company?: string;
    role?: string;
    url?: string;
    angle?: string;
    type?: GenerationType;
    jdText?: string;
  };

  const { company, role, url, angle, type = "cover-letter", jdText: clientJd } = body;

  if (!company || !role) {
    return NextResponse.json({ error: "company and role are required" }, { status: 400 });
  }

  const feature = type === "tailoring-notes" ? "tailor-resume" : "cover-letter";
  const refusal = await refuseIfOff(feature);
  if (refusal) return refusal;

  if (!(await hasAiKey()) && !["ollama"].includes(
    (await readConfig()).ai?.provider ?? ""
  )) {
    return NextResponse.json({ error: missingKeyMessage }, { status: 400 });
  }

  const [config, profile] = await Promise.all([readConfig(), readProfile()]);

  // Fetch JD text server-side if not provided by client
  const jdText = clientJd ?? (url ? await fetchJdText(url, company) : "");

  const job: JobContext = { company, role, url, jdText, angle };
  const systemPrompt = buildSystemPrompt(profile);
  const userPrompt = buildUserPrompt(job, type);

  const messages = [
    { role: "system" as const, content: systemPrompt },
    { role: "user" as const, content: userPrompt },
  ];

  try {
    const stream = await streamGenerate(config.ai ?? {}, messages, feature);
    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Transfer-Encoding": "chunked",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// Separate endpoint for fetching JD text client can display before generating
export async function GET(req: NextRequest) {
  const url = new URL(req.url).searchParams.get("url");
  if (!url) return NextResponse.json({ text: "" });
  const text = await fetchJdText(url);
  return NextResponse.json({ text });
}
