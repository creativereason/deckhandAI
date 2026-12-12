// Browser-side call to /api/profile/import. Sends a file or pasted text and returns what was found.
import type { ResumeImport } from "@/lib/resume-import";

export type ImportResult = { ok: true; result: ResumeImport } | { ok: false; error: string };

export async function importResume({ file, text }: { file?: File | null; text?: string }): Promise<ImportResult> {
  const form = new FormData();
  if (file) form.set("file", file);
  else form.set("text", text ?? "");
  try {
    const res = await fetch("/api/profile/import", { method: "POST", body: form });
    const body = await res.json().catch(() => ({})) as ResumeImport & { error?: unknown };
    if (res.ok) return { ok: true, result: body };
    return { ok: false, error: typeof body.error === "string" ? body.error : `Request failed (${res.status})` };
  } catch {
    return { ok: false, error: "Couldn't reach Deckhand. Check your connection and try again." };
  }
}
