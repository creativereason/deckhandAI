/**
 * Sets up or updates the Supabase database from supabase/migrations.
 *
 *   pnpm db:migrate        apply every migration the database has not recorded yet
 *
 * Vercel runs this before `next build` on production builds (see vercel.json), so a
 * one-click deploy creates its own tables. It does nothing unless the data backend is
 * Supabase and POSTGRES_URL_NON_POOLING (set by the Vercel Supabase integration) or
 * SUPABASE_DB_URL is present. A database set up by hand in the SQL editor is left alone.
 * Set DECKHAND_SKIP_MIGRATIONS=1 to turn it off.
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { Client } from "pg";
import { dataBackend } from "@/lib/data-backend";
import {
  applyMigrations,
  connectionConfig,
  describeResult,
  migrationDecision,
  parseMigrations,
  pgMigrationDb,
  type Migration,
} from "@/lib/migrations";

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");

async function loadMigrations(): Promise<Migration[]> {
  const files = (await readdir(MIGRATIONS_DIR)).filter((file) => file.endsWith(".sql"));
  const sources = await Promise.all(
    files.map(async (file) => ({ file, sql: await readFile(join(MIGRATIONS_DIR, file), "utf-8") })),
  );
  return parseMigrations(sources);
}

async function main(): Promise<void> {
  const decision = migrationDecision(process.env, dataBackend());
  if (!decision.run) {
    console.log(`[migrations] Skipped: ${decision.reason}.`);
    return;
  }
  const client = new Client(connectionConfig(decision.url));
  await client.connect();
  try {
    const result = await applyMigrations(pgMigrationDb(client), await loadMigrations());
    console.log(`[migrations] ${describeResult(result)}`);
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(`[migrations] Failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
