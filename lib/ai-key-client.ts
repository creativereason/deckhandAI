// Browser-side calls to /api/ai-key. Each returns the server's own explanation on failure.
import type { SaveAiKeyRequest } from "@/lib/ai-key-schema";

export type KeyResult = { ok: true } | { ok: false; error: string };

async function asResult(res: Response): Promise<KeyResult> {
  if (res.ok) return { ok: true };
  const body = await res.json().catch(() => ({})) as { error?: unknown };
  return { ok: false, error: typeof body.error === "string" ? body.error : `Request failed (${res.status})` };
}

export async function submitAiKey(request: SaveAiKeyRequest): Promise<KeyResult> {
  try {
    const res = await fetch("/api/ai-key", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    return await asResult(res);
  } catch {
    return { ok: false, error: "Couldn't reach Deckhand. Check your connection and try again." };
  }
}

export async function removeAiKey(): Promise<KeyResult> {
  try {
    return await asResult(await fetch("/api/ai-key", { method: "DELETE" }));
  } catch {
    return { ok: false, error: "Couldn't reach Deckhand. Check your connection and try again." };
  }
}
