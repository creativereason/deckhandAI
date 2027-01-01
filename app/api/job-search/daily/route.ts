import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { dailySearchStatus, DailySearchRefusedError, setDailySearch } from "@/lib/daily-search-status";
import { parseBody } from "@/lib/parse-body";

export const dynamic = "force-dynamic";

const Choice = z.strictObject({ enabled: z.boolean() });

async function answer(work: () => Promise<unknown>): Promise<NextResponse> {
  try {
    return NextResponse.json(await work());
  } catch (err) {
    if (err instanceof DailySearchRefusedError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("Daily search setting failed:", err);
    return NextResponse.json({ error: "Couldn't use the daily search setting. Try again." }, { status: 500 });
  }
}

// Session-only (proxy.ts). Whether the search runs each weekday morning, and how the last one went.
export async function GET() {
  return answer(dailySearchStatus);
}

export async function PUT(req: NextRequest) {
  const body = await parseBody(req, Choice);
  if ("response" in body) return body.response;
  return answer(() => setDailySearch(body.value.enabled));
}
