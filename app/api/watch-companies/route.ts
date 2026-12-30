import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { parseBody } from "@/lib/parse-body";
import { checkWatched, defaultWatchDeps, watchedRows } from "@/lib/watch-check";
import { WatchNotSetUpError } from "@/lib/watch-store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CheckBody = z.strictObject({ force: z.boolean() });

function failed(err: unknown): NextResponse {
  if (err instanceof WatchNotSetUpError) return NextResponse.json({ error: err.message }, { status: 503 });
  console.error("Watch companies failed:", err);
  return NextResponse.json({ error: "Couldn't check your companies. Try again." }, { status: 500 });
}

// Session-only (proxy.ts). The watched companies and what the last check of each found.
export async function GET() {
  try {
    return NextResponse.json(await watchedRows(defaultWatchDeps()));
  } catch (err) {
    return failed(err);
  }
}

/** Checks the boards that are due (`force`: all of them) and adds new matching roles to the Inbox. */
export async function POST(req: NextRequest) {
  if (process.env.DEMO_MODE === "true") return NextResponse.json({ error: "Checking job boards is off in the demo." }, { status: 403 });
  const body = await parseBody(req, CheckBody);
  if ("response" in body) return body.response;
  try {
    return NextResponse.json(await checkWatched(body.value, defaultWatchDeps()));
  } catch (err) {
    return failed(err);
  }
}
