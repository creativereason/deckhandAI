// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DAILY_TIME_ZONE } from "@/lib/daily-search";

const root = path.resolve(__dirname, "../..");
const vercel = JSON.parse(readFileSync(path.join(root, "vercel.json"), "utf8"));
const schedule = vercel.schedules["daily-search"];
const source = `app/${schedule.function}/route.ts`;

describe("vercel.json daily search schedule", () => {
  // O — One
  it("points to a route file that exists when read", () => {
    expect(existsSync(path.join(root, source))).toBe(true);
  });

  it("gives that route the private schedule trigger, and only that one", () => {
    expect(vercel.functions[source]).toEqual({ experimentalTriggers: [{ type: "schedule/v1beta" }] });
  });

  // B — Boundary: weekdays only, in the time zone the runner dates by
  it("returns weekdays at 7 in the runner's time zone", () => {
    expect([schedule.schedule, schedule.timezone]).toEqual(["0 7 * * 1-5", DAILY_TIME_ZONE]);
  });

  it("keeps the build command and uses no crons", () => {
    expect([vercel.buildCommand, vercel.crons]).toEqual(["pnpm db:migrate && pnpm build", undefined]);
  });

  it("gives the route 300 seconds", () => {
    expect(readFileSync(path.join(root, source), "utf8")).toContain("export const maxDuration = 300;");
  });
});
