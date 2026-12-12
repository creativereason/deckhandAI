// Server-only: where the AI provider key comes from. AI_API_KEY in the environment
// always wins. On a Supabase setup the key can also be added in the app, and is kept
// sealed in the app_secrets table (see lib/secret-box.ts). A GitHub data repo never
// holds the key, so there the environment is the only place for it.
import { dataBackend } from "@/lib/data-backend";
import { openSecret, sealSecret, secretBoxKey } from "@/lib/secret-box";
import { getSupabase } from "@/lib/supabase";
import { supabaseServerKey } from "@/lib/supabase-env";

const TABLE = "app_secrets";
const AI_KEY_NAME = "ai-api-key";

export type AiKeySource = "env" | "stored" | null;
export interface AiKeyStatus { configured: boolean; source: AiKeySource; storable: boolean }

function envKey(): string {
  return process.env.AI_API_KEY?.trim() ?? "";
}

function boxKey(): Buffer {
  return secretBoxKey(supabaseServerKey(process.env) ?? "");
}

export function canStoreAiKey(): boolean {
  return dataBackend() === "supabase" && !!supabaseServerKey(process.env);
}

// A missing table (a database set up by hand before this migration) or a key sealed
// under an old server key reads as "no key", so the app asks for one again.
async function readStoredKey(): Promise<string> {
  if (!canStoreAiKey()) return "";
  const { data, error } = await getSupabase().from(TABLE).select("ciphertext").eq("name", AI_KEY_NAME).maybeSingle();
  if (error) {
    console.warn(`Reading the stored AI key failed: ${error.message}`);
    return "";
  }
  return data ? openSecret(String(data.ciphertext), boxKey()) ?? "" : "";
}

export async function resolveAiKey(): Promise<string> {
  return envKey() || readStoredKey();
}

export async function hasAiKey(): Promise<boolean> {
  return (await resolveAiKey()) !== "";
}

export async function aiKeyStatus(): Promise<AiKeyStatus> {
  const storable = canStoreAiKey();
  if (envKey()) return { configured: true, source: "env", storable };
  const configured = (await readStoredKey()) !== "";
  return { configured, source: configured ? "stored" : null, storable };
}

export async function saveAiKey(apiKey: string): Promise<void> {
  if (!canStoreAiKey()) throw new Error("This setup keeps the AI key in the AI_API_KEY environment variable.");
  const ciphertext = sealSecret(apiKey.trim(), boxKey());
  const { error } = await getSupabase().from(TABLE).upsert({ name: AI_KEY_NAME, ciphertext });
  if (error) throw new Error(`Couldn't save the key: ${error.message}`);
}

export async function deleteAiKey(): Promise<void> {
  if (!canStoreAiKey()) return;
  const { error } = await getSupabase().from(TABLE).delete().eq("name", AI_KEY_NAME);
  if (error) throw new Error(`Couldn't remove the key: ${error.message}`);
}
