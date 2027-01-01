#!/usr/bin/env node
/**
 * scripts/demo.mjs
 *
 * Runs Deckhand on your machine in demo mode with the sample data. No account,
 * AI key or database is needed, and nothing you change is saved.
 *
 * Usage:
 *   pnpm demo                  Alex Chen, a design leader (default)
 *   pnpm demo dev              Jordan Rivera, a staff engineer
 *   pnpm demo onboarding       an empty account, which opens the setup wizard
 *   pnpm demo design --port 3001
 */

import { spawn } from "node:child_process";

const PERSONAS = ["design", "dev", "onboarding", "guide"];
const args = process.argv.slice(2);
const persona = PERSONAS.includes(args[0]) ? args.shift() : "design";

if (args[0] && !args[0].startsWith("-")) {
  console.error(`Unknown persona "${args[0]}". Pick one of: ${PERSONAS.join(", ")}`);
  process.exit(1);
}

console.log(`Starting the ${persona} demo. Open the address Next.js prints below.\n`);

const child = spawn("pnpm", ["exec", "next", "dev", ...args], {
  stdio: "inherit",
  env: {
    ...process.env,
    DEMO_MODE: "true",
    DEMO_PERSONA: persona,
    APP_PASSWORD: process.env.APP_PASSWORD ?? "demo",
    COOKIE_SECRET: process.env.COOKIE_SECRET ?? "local-demo-cookie-secret-at-least-32-chars",
  },
});

child.on("exit", (code) => process.exit(code ?? 0));
