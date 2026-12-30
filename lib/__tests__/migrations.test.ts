import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AGENT_SCOPES } from "@/lib/agent-scopes";
import {
  applyMigrations,
  connectionConfig,
  describeResult,
  migrationDecision,
  parseMigrations,
  pgMigrationDb,
  type Migration,
  type MigrationDb,
  type SqlClient,
} from "@/lib/migrations";

type DbState = { tracked: boolean; hasJobs: boolean; applied: string[]; names?: string[] };

// A fake database that records every statement and answers the few lookups the runner makes.
function fakeDb(state: DbState, failOn?: string) {
  const statements: string[] = [];
  const tx: SqlClient = {
    async query<Row>(text: string, params?: string[]) {
      statements.push(params ? `${text} [${params.join(", ")}]` : text);
      if (failOn && text.includes(failOn)) throw new Error("syntax error");
      if (text.includes("to_regclass")) return [{ tracked: state.tracked, has_jobs: state.hasJobs }] as Row[];
      if (text.includes("select version, name from")) return state.applied.map((version, i) => ({ version, name: state.names?.[i] })) as Row[];
      return [];
    },
  };
  let committed = false;
  const db: MigrationDb = {
    async transaction(work) {
      await work(tx);
      committed = true;
    },
  };
  return { db, statements, isCommitted: () => committed };
}

const first: Migration = { version: "20261112120000", name: "init", sql: "create table a ();" };
const second: Migration = { version: "20261113120000", name: "more", sql: "create table b ();" };

describe("parseMigrations", () => {
  // Z — Zero
  it("returns nothing for an empty folder", () => {
    expect(parseMigrations([])).toEqual([]);
  });

  // O — One
  it("reads the version and name from the file name", () => {
    expect(parseMigrations([{ file: "20261112120000_init_jobs.sql", sql: "select 1;" }])).toEqual([
      { version: "20261112120000", name: "init_jobs", sql: "select 1;" },
    ]);
  });

  // M — Many: filename order, whatever order the folder lists them in
  it("sorts migrations by version", () => {
    const sources = [
      { file: "20261114120000_c.sql", sql: "c" },
      { file: "20261112120000_a.sql", sql: "a" },
      { file: "20261113120000_b.sql", sql: "b" },
    ];
    expect(parseMigrations(sources).map((m) => m.name)).toEqual(["a", "b", "c"]);
  });

  // E — Exceptions: notes and stray files are not migrations
  it("ignores files that are not named like a migration", () => {
    const sources = [
      { file: "README.md", sql: "" },
      { file: "seed.sql", sql: "" },
      { file: "2026_short.sql", sql: "" },
    ];
    expect(parseMigrations(sources)).toEqual([]);
  });
});

describe("migrationDecision", () => {
  const url = "postgres://postgres:pw@db.example.com:5432/postgres";

  // Z — Zero: a GitHub data repo deploy has no database to set up
  it("skips when the data backend is GitHub", () => {
    expect(migrationDecision({ POSTGRES_URL_NON_POOLING: url }, "github")).toEqual({
      run: false,
      reason: "the data backend is the GitHub data repo",
    });
  });

  // Z — Zero
  it("skips when no direct database URL is set", () => {
    expect(migrationDecision({}, "supabase")).toMatchObject({ run: false });
  });

  // O — One: the Vercel Supabase integration's variable
  it("runs with the integration's non-pooling URL", () => {
    expect(migrationDecision({ POSTGRES_URL_NON_POOLING: url }, "supabase")).toEqual({ run: true, url });
  });

  // O — One: a manual setup names its own URL
  it("runs with SUPABASE_DB_URL when the integration's URL is absent", () => {
    expect(migrationDecision({ SUPABASE_DB_URL: url }, "supabase")).toEqual({ run: true, url });
  });

  // I — Interface: the integration's URL wins when both are set
  it("prefers POSTGRES_URL_NON_POOLING over SUPABASE_DB_URL", () => {
    const env = { POSTGRES_URL_NON_POOLING: url, SUPABASE_DB_URL: "postgres://other" };
    expect(migrationDecision(env, "supabase")).toEqual({ run: true, url });
  });

  // B — Boundary: a preview build shares the production database, so it must not change it
  it("skips preview builds on Vercel", () => {
    const env = { POSTGRES_URL_NON_POOLING: url, VERCEL_ENV: "preview" };
    expect(migrationDecision(env, "supabase")).toEqual({
      run: false,
      reason: "this is a preview build, and only production builds change the database",
    });
  });

  // B — Boundary
  it("runs production builds on Vercel", () => {
    const env = { POSTGRES_URL_NON_POOLING: url, VERCEL_ENV: "production" };
    expect(migrationDecision(env, "supabase")).toEqual({ run: true, url });
  });

  // E — Exceptions: an escape hatch for anyone who manages the schema themselves
  it("skips when DECKHAND_SKIP_MIGRATIONS is 1", () => {
    const env = { POSTGRES_URL_NON_POOLING: url, DECKHAND_SKIP_MIGRATIONS: "1" };
    expect(migrationDecision(env, "supabase")).toEqual({ run: false, reason: "DECKHAND_SKIP_MIGRATIONS is set" });
  });
});

describe("connectionConfig", () => {
  // O — One: only the parts pg needs, with any query string such as sslmode dropped
  it("splits a hosted database URL and turns on TLS", () => {
    const config = connectionConfig("postgres://postgres.abc:p%40ss@aws-0.pooler.supabase.com:5432/postgres?sslmode=require&supa=base");
    expect(config).toEqual({
      host: "aws-0.pooler.supabase.com",
      port: 5432,
      database: "postgres",
      user: "postgres.abc",
      password: "p@ss",
      ssl: { rejectUnauthorized: false },
    });
  });

  // B — Boundary: defaults for a URL that leaves the port and database out
  it("defaults the port to 5432 and the database to postgres", () => {
    expect(connectionConfig("postgres://u:p@db.example.com")).toMatchObject({ port: 5432, database: "postgres" });
  });

  // B — Boundary: a local database has no TLS
  it("turns TLS off for a local database", () => {
    expect(connectionConfig("postgres://u:p@localhost:54322/postgres").ssl).toBe(false);
    expect(connectionConfig("postgres://u:p@127.0.0.1:54322/postgres").ssl).toBe(false);
  });

  // E — Exceptions
  it("throws on a value that is not a URL", () => {
    expect(() => connectionConfig("not a url")).toThrow();
  });
});

describe("applyMigrations", () => {
  // Z — Zero: a brand new database from the one-click deploy
  it("applies every migration to a new database and records each one", async () => {
    const { db, statements, isCommitted } = fakeDb({ tracked: false, hasJobs: false, applied: [] });
    expect(await applyMigrations(db, [first, second])).toEqual({ status: "applied", versions: [first.version, second.version] });
    expect(statements).toContain(first.sql);
    expect(statements).toContain(second.sql);
    expect(statements.filter((s) => s.startsWith("insert into supabase_migrations"))).toHaveLength(2);
    expect(isCommitted()).toBe(true);
  });

  // O — One: only what is missing runs
  it("applies only migrations that are not recorded yet", async () => {
    const { db, statements } = fakeDb({ tracked: true, hasJobs: true, applied: [first.version] });
    expect(await applyMigrations(db, [first, second])).toEqual({ status: "applied", versions: [second.version] });
    expect(statements).not.toContain(first.sql);
    expect(statements).toContain(second.sql);
  });

  // M — Many: a redeploy with nothing new changes nothing
  it("reports up to date when every migration is recorded", async () => {
    const { db, statements } = fakeDb({ tracked: true, hasJobs: true, applied: [first.version, second.version] });
    expect(await applyMigrations(db, [first, second])).toEqual({ status: "up-to-date" });
    expect(statements).not.toContain(first.sql);
  });

  // B — Boundary: a database set up by hand in the SQL editor has tables but no history,
  // and the migrations are not safe to run twice, so the runner leaves it alone
  it("leaves a database set up by hand untouched", async () => {
    const { db, statements } = fakeDb({ tracked: false, hasJobs: true, applied: [] });
    expect(await applyMigrations(db, [first, second])).toEqual({ status: "untracked" });
    expect(statements.some((s) => s.includes("create table if not exists supabase_migrations"))).toBe(false);
    expect(statements).not.toContain(first.sql);
  });

  // I — Interface: two builds at once must not both apply the same migration
  it("takes a lock before it reads what is applied", async () => {
    const { db, statements } = fakeDb({ tracked: false, hasJobs: false, applied: [] });
    await applyMigrations(db, [first]);
    expect(statements[0]).toContain("pg_advisory_xact_lock");
  });

  // I — Interface: the history matches the Supabase CLI's, so `supabase db push` keeps working
  it("records the version and name in the Supabase CLI's table", async () => {
    const { db, statements } = fakeDb({ tracked: false, hasJobs: false, applied: [] });
    await applyMigrations(db, [first]);
    expect(statements).toContain(
      "insert into supabase_migrations.schema_migrations (version, name) values ($1, $2) [20261112120000, init]",
    );
  });

  // E — Exceptions: a failing migration fails the run, so the deploy stops
  it("passes a failing migration's error on", async () => {
    const { db, isCommitted } = fakeDb({ tracked: false, hasJobs: false, applied: [] }, "create table b");
    await expect(applyMigrations(db, [first, second])).rejects.toThrow("syntax error");
    expect(isCommitted()).toBe(false);
  });
});

describe("describeResult", () => {
  it("names the migrations it applied", () => {
    expect(describeResult({ status: "applied", versions: ["1", "2"] })).toBe("Applied 2 migrations: 1, 2.");
  });

  it("says when there is nothing to do", () => {
    expect(describeResult({ status: "up-to-date" })).toBe("The database is up to date.");
  });

  it("explains why a hand-built database was left alone", () => {
    expect(describeResult({ status: "untracked" })).toContain("left it unchanged");
  });
});

describe("pgMigrationDb", () => {
  function fakeClient(failOn?: string) {
    const calls: string[] = [];
    const client = {
      async query(text: string, params?: string[]) {
        calls.push(text);
        if (failOn && text === failOn) throw new Error("boom");
        return { rows: params ? [{ echoed: params[0] }] : [] };
      },
    };
    return { client, calls };
  }

  // O — One
  it("wraps the work in begin and commit and returns pg's rows", async () => {
    const { client, calls } = fakeClient();
    let rows: unknown[] = [];
    await pgMigrationDb(client).transaction(async (tx) => {
      rows = await tx.query("select $1", ["x"]);
    });
    expect(calls).toEqual(["begin", "select $1", "commit"]);
    expect(rows).toEqual([{ echoed: "x" }]);
  });

  // E — Exceptions
  it("rolls back and rethrows when the work fails", async () => {
    const { client, calls } = fakeClient("bad");
    const run = pgMigrationDb(client).transaction(async (tx) => {
      await tx.query("bad");
    });
    await expect(run).rejects.toThrow("boom");
    expect(calls).toEqual(["begin", "bad", "rollback"]);
  });
});

describe("the migrations folder", () => {
  const folder = join(process.cwd(), "supabase/migrations");
  const migrations = parseMigrations(readdirSync(folder).map((file) => ({ file, sql: readFileSync(join(folder, file), "utf8") })));

  // B — Boundary: a scope the code offers but the database refuses would fail on insert
  it("ends with an agents scope check that allows exactly the scopes the code offers", () => {
    const latest = migrations.filter((m) => m.sql.includes("scopes <@ array[")).at(-1)!;
    const list = /scopes <@ array\[([^\]]*)\]/.exec(latest.sql)![1];

    expect([...list.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort()).toEqual([...AGENT_SCOPES].sort());
  });
});

describe("applyMigrations on a database set up with Supabase's own tools", () => {
  // B — Boundary: those record when a file was run, not the date in its name
  it("runs only what is missing when the names match but the dates don't", async () => {
    const { db, statements } = fakeDb({ tracked: true, hasJobs: true, applied: ["20261113003827"], names: ["init"] });
    expect(await applyMigrations(db, [first, second])).toEqual({ status: "applied", versions: [second.version] });
    expect(statements).not.toContain(first.sql);
  });
});
