import { NextRequest, NextResponse } from "next/server";
import { readConfig } from "@/lib/config-repository";
import { readDataFile } from "@/lib/data-store";
import { fetchGenerate } from "@/lib/model";
import { buildSystemPrompt } from "@/lib/prompts";
import { fetchJdText } from "@/lib/fetch-jd";
import type { Profile } from "@/lib/profile";
import { parseTailoredResume } from "@/lib/parse-tailored-resume";
import { refuseIfOff } from "@/lib/ai-feature-gate";
import { bulletRanges, fitToRanges } from "@/lib/resume-bullets";

/** Generating a long JSON answer can take over a minute; give the function room instead of the platform default. */
export const maxDuration = 120;

const TAILOR_MAX_TOKENS = 8192;

export interface TailoredResume {
  title: string;
  profileBullets: string[];
  experience: { company: string; role: string; bullets: string[] }[];
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json() as { company: string; role: string; url?: string };
    const { company, role, url } = body;

    if (!company || !role) {
      return NextResponse.json({ error: "company and role are required" }, { status: 400 });
    }

    const refusal = await refuseIfOff("tailor-resume");
    if (refusal) return refusal;

    const [config, profileRaw] = await Promise.all([
      readConfig(),
      readDataFile("data/profile.json"),
    ]);

    const profile = JSON.parse(profileRaw) as Profile;
    const jdText = url ? await fetchJdText(url, company) : "";

    const systemPrompt = buildSystemPrompt(profile);

    const experience = profile.experience ?? [];
    const ranges = bulletRanges(experience);
    const experienceList = experience
      .map((e, idx) => {
        const { min, max } = ranges[idx];
        const budget = min === max ? `${max}` : `${min} to ${max}`;
        const pool = e.bullets.map((b, i) => `    ${i + 1}. ${b}`).join("\n");
        return `- ${e.role} at ${e.company} (${e.start || "dates unknown"} to ${e.end ?? (e.start ? "present" : "unknown")}; select ${budget} bullets)\n  Available pool:\n${pool}`;
      })
      .join("\n\n");

    const userPrompt = `Tailor this candidate's resume for the following role. Return only valid JSON — no prose, no markdown fences.

ROLE: ${role} at ${company}
${jdText ? `\nJOB DESCRIPTION:\n${jdText.slice(0, 6000)}` : ""}

CANDIDATE'S EXPERIENCE — bullet pools per role (use exact company and role names):
${experienceList}

Return a JSON object with this exact shape:
{
  "title": "updated title line (max 3 segments separated by — matching the target role language)",
  "profileBullets": ["bullet 1", "bullet 2", "bullet 3", "bullet 4"],
  "experience": [
    { "company": "exact company name", "role": "exact role name", "bullets": ["bullet 1", "bullet 2", ...] }
  ]
}

Rules:
- title: mirror the target role's language, max 3 segments
- profileBullets: reorder or lightly reword the existing 4 profile bullets to front-load what this JD emphasizes most — do not invent new ones
- experience: for each role, choose only the bullets from its available pool that best show what this job asks for, most relevant first, and lightly reword them to match JD keywords — do not fabricate bullets not in the pool and do not merge several into one; include all positions; stay within the number of bullets stated for each role, using the higher number only when the extra bullet is clearly relevant to this job
- Apply all writing style rules from the system prompt
- Return only the JSON object, nothing else`;

    // A tailored resume is a long JSON document; the default 2048-token limit cut it off mid-structure.
    const raw = await fetchGenerate(config.ai ?? {}, [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ], { feature: "tailor-resume", maxTokens: TAILOR_MAX_TOKENS });

    const tailored = parseTailoredResume(raw);
    return NextResponse.json({ ...tailored, experience: fitToRanges(tailored.experience, experience) });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
