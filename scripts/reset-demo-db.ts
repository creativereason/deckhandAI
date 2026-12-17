/**
 * Puts the public demo's Supabase database back to the sample data.
 *
 *   pnpm demo:reset           reset the database at DEMO_DATABASE_URL
 *   pnpm demo:reset --print   print the SQL instead, to run in the Supabase SQL editor
 *
 * DEMO_DATABASE_URL is the demo project's session pooler connection string (Supabase
 * dashboard > Connect > Session pooler). The reset removes every job, the change history
 * and the config, profile and scrape targets, then inserts data/*.sample.json in one
 * transaction. Bot keys and a saved AI key are left alone.
 * .github/workflows/reset-demo.yml runs it every night.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Client } from "pg";
import { buildDemoResetSql, demoResetDecision, type DemoSamples } from "@/lib/demo-reset";
import { connectionConfig } from "@/lib/migrations";

async function sample(name: string): Promise<unknown> {
  return JSON.parse(await readFile(join(process.cwd(), "data", `${name}.sample.json`), "utf-8"));
}

async function loadSamples(): Promise<DemoSamples> {
  const [jobs, config, profile, scrapeTargets] = await Promise.all(
    ["jobs", "config", "profile", "scrape-targets"].map(sample),
  );
  return { jobs: jobs as DemoSamples["jobs"], config, profile, scrapeTargets };
}

async function main(): Promise<void> {
  const sql = buildDemoResetSql(await loadSamples());
  if (process.argv.includes("--print")) {
    process.stdout.write(sql);
    return;
  }
  const decision = demoResetDecision(process.env);
  if (!decision.run) throw new Error(decision.reason);
  const config = connectionConfig(decision.url);
  console.log(`[demo-reset] Resetting the demo database at ${config.host}...`);
  const client = new Client(config);
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
  console.log("[demo-reset] Done.");
}

main().catch((error: unknown) => {
  console.error(`[demo-reset] Failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
