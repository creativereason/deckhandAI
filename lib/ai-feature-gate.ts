// Server-only: enforces the choices in lib/ai-features.ts before anything is spent.
// When the settings can't be read, nothing runs by itself, and a request is told to try again
// (not that the feature is off).
import { NextResponse } from "next/server";
import { allowed, runsByItself, type SwitchableFeature } from "@/lib/ai-features";
import { offMessage } from "@/lib/ai-feature-names";
import { readSavedConfig } from "@/lib/config-repository";

const UNREADABLE = "Couldn't read your AI settings. Try again.";
export async function mayRunByItself(feature: SwitchableFeature): Promise<boolean> {
  const config = await readSavedConfig();
  return config !== null && runsByItself(config, feature);
}

/** For work a person asked for: the answer to send instead, or null to go ahead. */
export async function refuseIfOff(feature: SwitchableFeature): Promise<NextResponse | null> {
  const config = await readSavedConfig();
  if (config === null) return NextResponse.json({ error: UNREADABLE }, { status: 503 });
  return allowed(config, feature) ? null : NextResponse.json({ error: offMessage(feature) }, { status: 403 });
}
