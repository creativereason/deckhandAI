// The browser side of changing a job through /api/jobs. A refused write (a stale tab naming
// a section the job has left, demo mode, a server error) comes back as a message, so no
// caller can mistake it for success.
export type ChangeResult = { ok: true } | { ok: false; message: string };

export async function changeJob(method: "DELETE" | "PATCH", body: object, fetchFn: typeof fetch = fetch): Promise<ChangeResult> {
  try {
    const res = await fetchFn("/api/jobs", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) return { ok: true };
    const detail = (await res.json().catch(() => ({}))) as { error?: unknown };
    return { ok: false, message: typeof detail.error === "string" ? detail.error : `Request failed (${res.status})` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "Request failed" };
  }
}
