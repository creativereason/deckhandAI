import { NextRequest, NextResponse } from "next/server";
import { readSavedConfig, writeConfig } from "@/lib/config-repository";
import { resolveAiSettings } from "@/lib/ai-settings";
import { aiKeyStatus } from "@/lib/ai-key";
import { parseBody } from "@/lib/parse-body";
import { ConfigBody } from "@/lib/request-schemas";

export async function GET() {
  try {
    const config = await readSavedConfig();
    // Pages save back what they load here, so an unreadable config must not look like an empty one.
    if (!config) return NextResponse.json({ error: "Couldn't read your settings. Try again." }, { status: 503 });
    const { effective, envLocked } = resolveAiSettings(config.ai);
    const key = await aiKeyStatus();
    return NextResponse.json({
      ...config,
      ai_key_configured: key.configured,
      ai_key_source: key.source,
      ai_key_storable: key.storable,
      ai_effective: effective,
      ai_env_locked: envLocked,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// GET adds these for display; a page that saves the config it loaded must not store them.
const READ_ONLY_FIELDS = ["ai_key_configured", "ai_key_source", "ai_key_storable", "ai_effective", "ai_env_locked"];

function withoutReadOnly(data: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(data).filter(([name]) => !READ_ONLY_FIELDS.includes(name)));
}

export async function PUT(req: NextRequest) {
  const body = await parseBody(req, ConfigBody);
  if ("response" in body) return body.response;
  try {
    await writeConfig(withoutReadOnly(body.value));
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
