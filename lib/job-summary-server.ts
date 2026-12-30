// Server-only: pulls in config + model. Kept out of lib/job-summary.ts so
// client components can import the pure helpers without bundling server deps.
import { readConfig } from "@/lib/config-repository";
import { fetchGenerate } from "@/lib/model";
import { buildAiSummaryPrompt, normalizeAiSummary, type SummaryJobContext } from "@/lib/job-summary";
import { hasAiKey } from "@/lib/ai-key";
import { mayRunByItself } from "@/lib/ai-feature-gate";

/**
 * Best-effort aiSummary generation. Returns "" when AI is not configured,
 * when there is no source text to summarize (a summary invented from just
 * company+role would be hallucination, not extraction), or when the provider
 * call fails — callers write the job either way.
 *
 * Unless a person asked for it, it also returns "" when summaries don't run by themselves.
 * A caller passing `asked` must have checked refuseIfOff("summary") first.
 */
export async function generateAiSummary(job: SummaryJobContext, { asked = false } = {}): Promise<string> {
  if (!job.jdText?.trim() && !job.notes?.trim()) return "";
  if (!asked && !(await mayRunByItself("summary"))) return "";
  const config = await readConfig();
  if (!(await hasAiKey()) && config.ai?.provider !== "ollama") return "";
  try {
    const { system, user } = buildAiSummaryPrompt(job);
    const raw = await fetchGenerate(config.ai ?? {}, [
      { role: "system", content: system },
      { role: "user", content: user },
    ], { feature: "summary" });
    return normalizeAiSummary(raw);
  } catch {
    return "";
  }
}
