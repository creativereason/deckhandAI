import { NextResponse } from "next/server";
import { aiKeyStatus, canStoreAiKey, deleteAiKey, saveAiKey } from "@/lib/ai-key";
import { SaveAiKeySchema } from "@/lib/ai-key-schema";
import { checkAiKey } from "@/lib/model";
import { parseBody } from "@/lib/parse-body";

// Session-only (proxy.ts). The key is tried against the provider before it is saved,
// and it never comes back out: GET reports only whether one is set and where from.
export async function GET() {
  return NextResponse.json(await aiKeyStatus());
}

function refusal(): string | null {
  if (process.env.AI_API_KEY?.trim()) return "AI_API_KEY is set in the environment, so the key is managed there.";
  if (!canStoreAiKey()) return "This setup keeps the AI key in the AI_API_KEY environment variable.";
  return null;
}

export async function POST(req: Request) {
  const blocked = refusal();
  if (blocked) return NextResponse.json({ error: blocked }, { status: 409 });
  const parsed = await parseBody(req, SaveAiKeySchema);
  if ("response" in parsed) return parsed.response;
  const { apiKey, ...ai } = parsed.value;
  const check = await checkAiKey(ai, apiKey);
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });
  try {
    await saveAiKey(apiKey);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    await deleteAiKey();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
