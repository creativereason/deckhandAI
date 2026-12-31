import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildDemoResetSql, demoResetDecision, DEMO_RESET_ACTOR, TABLES_TIED_TO_JOBS, type DemoSamples } from "@/lib/demo-reset";
import type { JobsData } from "@/lib/jobs";

function sample(name: string): unknown {
  return JSON.parse(readFileSync(join(process.cwd(), "data", `${name}.sample.json`), "utf-8"));
}

const samples: DemoSamples = {
  jobs: sample("jobs") as JobsData,
  config: sample("config"),
  profile: sample("profile"),
  scrapeTargets: sample("scrape-targets"),
};

function counter() {
  let n = 0;
  return () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
}

/** Pulls the JSON out of the nth dollar-quoted literal in the SQL. */
function literalAt(sql: string, index: number): unknown {
  const parts = sql.split("$deckhand_demo$");
  return JSON.parse(parts[index * 2 + 1]);
}

describe("buildDemoResetSql", () => {
  const sql = buildDemoResetSql(samples, counter());

  it("clears the board and inserts the samples in one transaction", () => {
    const lines = sql.split("\n").filter((line) => line && !line.startsWith("--"));
    expect(lines[0]).toBe("begin;");
    expect(lines[1]).toContain("'truncate '");
    expect(lines[2]).toBe("delete from public.documents;");
    expect(lines.at(-1)).toBe("commit;");
  });

  it("clears contacts visitors added, even where that table doesn't exist yet", () => {
    expect(sql).toContain("to_regclass('public.contacts') is not null");
    expect(sql).toContain("delete from public.contacts;");
    expect(sql).toContain("delete from public.company_links;");
  });

  it("empties every table the migrations link to jobs, or Postgres refuses the reset", () => {
    const folder = join(process.cwd(), "supabase", "migrations");
    const migrations = readdirSync(folder).map((file) => readFileSync(join(folder, file), "utf-8")).join("\n");
    const linked = migrations.split(/create table public\./).slice(1)
      .filter((table) => /references public\.jobs\b/.test(table.split("\n);")[0])).map((table) => table.match(/^\w+/)![0]);
    expect(linked.length).toBeGreaterThan(0);
    expect([...TABLES_TIED_TO_JOBS].sort()).toEqual(linked.sort());
    for (const table of linked) expect(sql).toContain(`'${table}'`);
  });

  it("leaves bot keys and the saved AI key alone", () => {
    expect(sql).not.toMatch(/agents|app_secrets/);
  });

  it("inserts every sample job and names the reset as the actor", () => {
    const rows = literalAt(sql, 1) as { company: string; section: string }[];
    const expected = Object.values(samples.jobs).reduce((total, list) => total + (Array.isArray(list) ? list.length : 0), 0);
    expect(rows).toHaveLength(expected);
    expect(new Set(rows.map((row) => row.section))).toEqual(new Set(Object.keys(samples.jobs)));
    expect(sql).toContain(`'${DEMO_RESET_ACTOR}', '${DEMO_RESET_ACTOR}'`);
  });

  it("writes the three documents under their stored names", () => {
    const documents = literalAt(sql, 0) as Record<string, unknown>;
    expect(Object.keys(documents).sort()).toEqual(["config", "profile", "scrape-targets"]);
    expect(documents.profile).toEqual(samples.profile);
  });

  it("refuses sample text that would end the quoted literal early", () => {
    const tampered = { ...samples, profile: { name: "x$deckhand_demo$; drop table public.jobs; --" } };
    expect(() => buildDemoResetSql(tampered, counter())).toThrow(/quote/);
  });
});

describe("demoResetDecision", () => {
  it("runs only with DEMO_DATABASE_URL", () => {
    expect(demoResetDecision({ DEMO_DATABASE_URL: " postgres://demo " })).toEqual({ run: true, url: "postgres://demo" });
  });

  it("never falls back to the app's own database settings", () => {
    const decision = demoResetDecision({
      SUPABASE_DB_URL: "postgres://mine",
      POSTGRES_URL_NON_POOLING: "postgres://mine",
      POSTGRES_URL: "postgres://mine",
    });
    expect(decision.run).toBe(false);
  });
});
