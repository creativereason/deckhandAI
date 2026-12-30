import { NextResponse } from "next/server";
import { z } from "zod";
import { refuseIfOff } from "@/lib/ai-feature-gate";
import { hasAiKey } from "@/lib/ai-key";
import { readConfig } from "@/lib/config-repository";
import { fetchGenerate, missingKeyMessage } from "@/lib/model";
import { buildResumeImportMessages, parseResumeImport } from "@/lib/resume-import";
import { extractResumeText, tidyResumeText } from "@/lib/resume-text";

// A long resume can take the model a minute or more to turn into JSON.
export const maxDuration = 120;

// Session-only (proxy.ts). Reads a resume and returns what it found; nothing is saved here.
// The wizard shows the result and saves it with the rest of the setup.
const PastedSchema = z.string().trim().min(1, "Paste your resume text or choose a file.").max(200_000);

class InputError extends Error {}

async function resumeTextFrom(req: Request): Promise<string> {
  const form = await req.formData().catch(() => { throw new InputError("Send the resume as a file or as pasted text."); });
  const file = form.get("file");
  // A form value is a string or a file; checking for string works across runtimes where File differs.
  if (file && typeof file !== "string" && file.size > 0) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    return extractResumeText({ name: file.name, type: file.type, bytes }).catch((err: Error) => { throw new InputError(err.message); });
  }
  const pasted = PastedSchema.safeParse(form.get("text") ?? "");
  if (!pasted.success) throw new InputError(pasted.error.issues[0].message);
  return tidyResumeText(pasted.data);
}

export async function POST(req: Request) {
  const refusal = await refuseIfOff("resume-import");
  if (refusal) return refusal;
  const config = await readConfig();
  if (!(await hasAiKey()) && config.ai?.provider !== "ollama") {
    return NextResponse.json({ error: missingKeyMessage }, { status: 400 });
  }
  try {
    const text = await resumeTextFrom(req);
    const raw = await fetchGenerate(config.ai ?? {}, buildResumeImportMessages(text), { feature: "resume-import", maxTokens: 8192 });
    return NextResponse.json(parseResumeImport(raw));
  } catch (err) {
    const status = err instanceof InputError ? 400 : 502;
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status });
  }
}
