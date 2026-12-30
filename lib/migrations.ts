import type { DataBackend } from "@/lib/data-backend";

/**
 * Applies the SQL files in supabase/migrations to the Supabase database, so a
 * one-click Vercel deploy needs no trip to the SQL editor. History lives in the
 * Supabase CLI's own table, so `supabase db push` and this runner agree on what
 * has been applied.
 */

export type Migration = { version: string; name: string; sql: string };
export type MigrationSource = { file: string; sql: string };

export interface SqlClient {
  query<Row>(text: string, params?: string[]): Promise<Row[]>;
}

export interface MigrationDb {
  transaction(work: (tx: SqlClient) => Promise<void>): Promise<void>;
}

export type MigrationDecision = { run: true; url: string } | { run: false; reason: string };

export type MigrationResult =
  | { status: "applied"; versions: string[] }
  | { status: "up-to-date" }
  | { status: "untracked" };

export type ConnectionConfig = {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl: false | { rejectUnauthorized: boolean };
};

const MIGRATION_FILE = /^(\d{14})_(\w+)\.sql$/;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

// Any fixed number works; it only has to be the same for every build of this app.
const LOCK = "select pg_advisory_xact_lock(4419620231)";
const STATE = `select to_regclass('supabase_migrations.schema_migrations') is not null as tracked,
  to_regclass('public.jobs') is not null as has_jobs`;
const HISTORY_TABLE = `create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
alter table supabase_migrations.schema_migrations add column if not exists name text`;
const APPLIED = "select version, name from supabase_migrations.schema_migrations";
const RECORD = "insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)";

export function parseMigrations(sources: MigrationSource[]): Migration[] {
  return sources
    .flatMap(({ file, sql }) => {
      const match = MIGRATION_FILE.exec(file);
      return match ? [{ version: match[1], name: match[2], sql }] : [];
    })
    .sort((a, b) => a.version.localeCompare(b.version));
}

/**
 * Whether this build should touch the database. A preview build on Vercel shares
 * the production database, so only production builds (and manual runs) change it.
 */
export function migrationDecision(env: Record<string, string | undefined>, backend: DataBackend): MigrationDecision {
  if (env.DECKHAND_SKIP_MIGRATIONS === "1") return { run: false, reason: "DECKHAND_SKIP_MIGRATIONS is set" };
  if (backend !== "supabase") return { run: false, reason: "the data backend is the GitHub data repo" };
  if (env.VERCEL_ENV && env.VERCEL_ENV !== "production") {
    return { run: false, reason: "this is a preview build, and only production builds change the database" };
  }
  const url = env.POSTGRES_URL_NON_POOLING || env.SUPABASE_DB_URL;
  if (!url) return { run: false, reason: "neither POSTGRES_URL_NON_POOLING nor SUPABASE_DB_URL is set" };
  return { run: true, url };
}

/**
 * Builds pg's settings from the URL by hand. pg reads `sslmode=require` in a URL as
 * full certificate checks, which Supabase's own certificate authority fails, so the
 * query string is dropped and the connection is encrypted without that check.
 */
export function connectionConfig(url: string): ConnectionConfig {
  const parsed = new URL(url);
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 5432),
    database: decodeURIComponent(parsed.pathname.slice(1)) || "postgres",
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    ssl: LOCAL_HOSTS.has(parsed.hostname) ? false : { rejectUnauthorized: false },
  };
}

/**
 * Tells whether the history already has a migration. Supabase's own tools record the time a file
 * was run instead of the time in its name, so a matching name counts too.
 */
async function historyCheck(tx: SqlClient): Promise<(migration: Migration) => boolean> {
  const rows = await tx.query<{ version: string; name?: string | null }>(APPLIED);
  const versions = new Set(rows.map((row) => row.version));
  const names = new Set(rows.map((row) => row.name));
  return ({ version, name }) => versions.has(version) || names.has(name);
}

async function migrateWithin(tx: SqlClient, migrations: Migration[]): Promise<MigrationResult> {
  await tx.query(LOCK);
  const [state] = await tx.query<{ tracked: boolean; has_jobs: boolean }>(STATE);
  // Tables with no history means someone ran the files by hand. They are not safe to run twice.
  if (!state.tracked && state.has_jobs) return { status: "untracked" };
  await tx.query(HISTORY_TABLE);
  const isApplied = await historyCheck(tx);
  const pending = migrations.filter((migration) => !isApplied(migration));
  for (const migration of pending) {
    await tx.query(migration.sql);
    await tx.query(RECORD, [migration.version, migration.name]);
  }
  return pending.length ? { status: "applied", versions: pending.map((m) => m.version) } : { status: "up-to-date" };
}

/** Applies every missing migration in one transaction: all of them land, or none do. */
export async function applyMigrations(db: MigrationDb, migrations: Migration[]): Promise<MigrationResult> {
  let result: MigrationResult = { status: "up-to-date" };
  await db.transaction(async (tx) => {
    result = await migrateWithin(tx, migrations);
  });
  return result;
}

export function describeResult(result: MigrationResult): string {
  if (result.status === "applied") {
    return `Applied ${result.versions.length} migrations: ${result.versions.join(", ")}.`;
  }
  if (result.status === "up-to-date") return "The database is up to date.";
  return "The database has Deckhand's tables but no migration history, so it was set up by hand. I left it unchanged.";
}

type PgClient = { query(text: string, params?: string[]): Promise<{ rows: unknown[] }> };

/** Adapts a connected pg Client. With no params, pg sends a whole file as one multi-statement query. */
export function pgMigrationDb(client: PgClient): MigrationDb {
  const tx: SqlClient = {
    async query<Row>(text: string, params?: string[]) {
      return (await client.query(text, params)).rows as Row[];
    },
  };
  return {
    async transaction(work) {
      await client.query("begin");
      try {
        await work(tx);
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    },
  };
}
