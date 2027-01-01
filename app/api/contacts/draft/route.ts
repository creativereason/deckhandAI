// Drafts a message to a contact. The person sends it themselves; nothing is saved here.
import { messageFor } from "@/lib/demo-limit";
import { NextRequest, NextResponse } from "next/server";
import { refuseIfOff } from "@/lib/ai-feature-gate";
import { hasAiKey } from "@/lib/ai-key";
import type { AppConfig } from "@/lib/config";
import { readConfig } from "@/lib/config-repository";
import { buildContactMessages, cleanDraft, draftJob, type DraftRecipient } from "@/lib/contact-draft";
import { CONTACT_NOT_FOUND, contactFailure } from "@/lib/contact-http";
import { DraftBody } from "@/lib/contact-schemas";
import { contactStore } from "@/lib/contacts-store";
import { getJob } from "@/lib/jobs-repository";
import { fetchGenerate, missingKeyMessage } from "@/lib/model";
import { parseBody } from "@/lib/parse-body";
import { readProfile } from "@/lib/profile-server";

export const dynamic = "force-dynamic";

const aiReady = async (config: AppConfig) => (await hasAiKey()) || config.ai?.provider === "ollama";

/** Whether Draft a message can produce anything, and if not, what to tell the person. */
export async function GET() {
  const refusal = await refuseIfOff("contact-message");
  if (refusal) return NextResponse.json({ available: false, reason: ((await refusal.json()) as { error: string }).error });
  if (!(await aiReady(await readConfig()))) return NextResponse.json({ available: false, reason: missingKeyMessage });
  return NextResponse.json({ available: true });
}

type Body = { contactId?: string; person?: { name: string; title: string; reason: string } };

async function recipientFor({ contactId, person }: Body): Promise<DraftRecipient | undefined> {
  if (person) return { ...person, note: "" };
  return contactStore().get(contactId!);
}

async function draft(config: AppConfig, messages: ReturnType<typeof buildContactMessages>): Promise<NextResponse> {
  try {
    const raw = await fetchGenerate(config.ai ?? {}, messages, { feature: "contact-message" });
    return NextResponse.json({ message: cleanDraft(raw) });
  } catch (err) {
    console.warn(`Draft failed: ${err instanceof Error ? err.message : String(err)}`);
    return NextResponse.json({ error: messageFor(err, "Couldn't draft the message. Check your AI settings and try again.") }, { status: 502 });
  }
}

export async function POST(req: NextRequest) {
  const body = await parseBody(req, DraftBody);
  if ("response" in body) return body.response;
  const refusal = await refuseIfOff("contact-message");
  if (refusal) return refusal;
  const config = await readConfig();
  if (!(await aiReady(config))) return NextResponse.json({ error: missingKeyMessage }, { status: 400 });
  try {
    const found = await getJob({ id: body.value.jobId });
    if (!found) return NextResponse.json({ error: "Job not found" }, { status: 404 });
    const recipient = await recipientFor(body.value);
    if (!recipient) return NextResponse.json({ error: CONTACT_NOT_FOUND }, { status: 404 });
    return draft(config, buildContactMessages(recipient, draftJob(found.job), await readProfile()));
  } catch (err) {
    return contactFailure(err);
  }
}
