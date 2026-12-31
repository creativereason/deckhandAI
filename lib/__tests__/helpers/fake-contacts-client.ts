// An in-memory stand-in for the parts of the Supabase client the contact store uses,
// including the unique index on the company, name, title and link keys.
import type { SupabaseClient } from "@supabase/supabase-js";

type Row = Record<string, unknown>;
interface Result { data: unknown; error: { code: string; message: string } | null }

const UNIQUE = ["company_key", "name_key", "title_key", "link_key"];
const clash = (rows: Row[], row: Row) => rows.some((other) => other.id !== row.id && UNIQUE.every((column) => other[column] === row[column]));
const DUPLICATE = { data: null, error: { code: "23505", message: "duplicate key" } };

export function fakeContactsClient(fail?: { code: string; message: string }) {
  const rows: Row[] = [];
  const calls: { ranges: [number, number][] } = { ranges: [] };
  let nextId = 0;

  function query() {
    const filters: [string, unknown][] = [];
    const orders: string[] = [];
    let mode: "select" | "insert" | "update" | "delete" = "select";
    let payload: Row = {};
    let range: [number, number] | null = null;
    let single = false;

    function run(): Result {
      if (fail) return { data: null, error: fail };
      const found = rows.filter((row) => filters.every(([column, value]) => row[column] === value));
      if (mode === "insert") {
        const row = { id: `00000000-0000-4000-8000-${String(++nextId).padStart(12, "0")}`, created_at: new Date().toISOString(), ...payload };
        if (clash(rows, row)) return DUPLICATE;
        rows.push(row);
        return { data: single ? row : [row], error: null };
      }
      if (mode === "update") {
        if (found.some((row) => clash(rows, { ...row, ...payload }))) return DUPLICATE;
        found.forEach((row) => Object.assign(row, payload));
      }
      if (mode === "delete") found.forEach((row) => rows.splice(rows.indexOf(row), 1));
      const sorted = [...found].sort((a, b) => orders.map((o) => String(a[o]).localeCompare(String(b[o]))).find((n) => n !== 0) ?? 0);
      const page = range ? sorted.slice(range[0], range[1] + 1) : sorted.slice(0, 1000);
      return { data: single ? (page[0] ?? null) : page, error: null };
    }

    const builder = {
      select: () => builder,
      insert: (row: Row) => { mode = "insert"; payload = row; return builder; },
      update: (changes: Row) => { mode = "update"; payload = changes; return builder; },
      delete: () => { mode = "delete"; return builder; },
      eq: (column: string, value: unknown) => { filters.push([column, value]); return builder; },
      order: (column: string) => { orders.push(column); return builder; },
      range: (from: number, to: number) => { range = [from, to]; calls.ranges.push(range); return builder; },
      single: () => { single = true; return builder; },
      maybeSingle: () => { single = true; return builder; },
      then: (resolve: (result: Result) => unknown) => Promise.resolve(run()).then(resolve),
    };
    return builder;
  }

  return { client: { from: () => query() } as unknown as SupabaseClient, rows, calls };
}
