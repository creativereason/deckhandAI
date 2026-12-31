// Server-only: reads and restores soft-deleted rows. Separate from JobRepository because the
// JSON backend removes jobs outright, so it has nothing to implement these with.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { JobSection } from "@/lib/jobs";

export interface DeletedRow {
  id: string;
  section: JobSection;
  company: string;
  role: string;
  url: string | null;
  fit: string | null;
  status: string | null;
  deleted_at: string;
}

export interface Deletion {
  job_id: string;
  actor: string;
  created_at: string;
}

export interface DeletedJobStore {
  list(): Promise<DeletedRow[]>;
  deletions(): Promise<Deletion[]>;
  /** Returns how many rows changed. */
  restore(ids: string[]): Promise<number>;
}

// Supabase caps a single response at 1000 rows by default, so reads must page.
const PAGE_SIZE = 1000;
// Ids travel in the request URL, so keep each batch short.
const RESTORE_BATCH_SIZE = 100;

type Page = { data: unknown; error: { message: string } | null };

function check(error: { message: string } | null, action: string): void {
  if (error) throw new Error(`Supabase ${action} failed: ${error.message}`);
}

/** Reads until a page comes back empty, which also copes with a lower server cap. */
async function readAll<T>(page: (from: number, to: number) => PromiseLike<Page>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE_SIZE - 1);
    check(error, "select");
    const found = (data ?? []) as T[];
    if (!found.length) return rows;
    rows.push(...found);
  }
}

async function restoreBatch(client: SupabaseClient, ids: string[]): Promise<number> {
  const { data, error } = await client
    .from("jobs").update({ deleted_at: null, last_actor: "user" })
    .in("id", ids).not("deleted_at", "is", null).select("id");
  check(error, "restore");
  return data?.length ?? 0;
}

export function createDeletedJobStore(client: SupabaseClient): DeletedJobStore {
  return {
    list: () => readAll<DeletedRow>((from, to) => client
      .from("jobs").select("id, section, company, role, url, fit, status, deleted_at")
      .not("deleted_at", "is", null).order("id").range(from, to)),
    deletions: () => readAll<Deletion>((from, to) => client
      .from("job_events").select("job_id, actor, created_at")
      .eq("action", "archive").order("created_at").order("id").range(from, to)),
    async restore(ids) {
      let restored = 0;
      for (let i = 0; i < ids.length; i += RESTORE_BATCH_SIZE) {
        restored += await restoreBatch(client, ids.slice(i, i + RESTORE_BATCH_SIZE));
      }
      return restored;
    },
  };
}
