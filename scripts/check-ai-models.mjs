#!/usr/bin/env node
// Says whether lib/ai-models.json is due for an update. Exits 1 when it is.
import { readFileSync } from "node:fs";
import { catalogProblems } from "./lib/ai-model-check.mjs";

const catalog = JSON.parse(readFileSync(new URL("../lib/ai-models.json", import.meta.url), "utf8"));
const problems = catalogProblems(catalog, new Date().toISOString().slice(0, 10));

if (problems.length === 0) {
  console.log(`AI models are current (checked ${catalog.checkedOn}).`);
} else {
  for (const problem of problems) console.log(`- ${problem}`);
  console.log("\nHow to update: docs/updating-ai-models.md");
  process.exitCode = 1;
}
