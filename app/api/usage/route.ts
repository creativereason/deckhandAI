import { NextResponse } from "next/server";
import { loadPriceBook } from "@/lib/ai-prices";
import { usageStore, type HistoryUnavailableReason } from "@/lib/usage-store";
import { braveMonth, compareModels, estimateMonth, historyStart, monthByFeature } from "@/lib/usage-summary";

export const dynamic = "force-dynamic";

const UNAVAILABLE: Record<HistoryUnavailableReason, string> = {
  github: "Usage history isn't kept with a GitHub data repo. It needs Supabase.",
  "not-set-up": "Usage history isn't set up yet. Apply the ai_usage database migration.",
};

// Session-only (proxy.ts).
export async function GET() {
  try {
    const now = new Date();
    const history = await usageStore().history(historyStart(now));
    if (!history.available) {
      return NextResponse.json({ available: false, reason: history.reason, message: UNAVAILABLE[history.reason] });
    }
    const book = await loadPriceBook({ now });
    return NextResponse.json({
      available: true,
      month: monthByFeature(history.records, book, now),
      brave: braveMonth(history.records, book, now),
      estimate: estimateMonth(history, book, now),
      comparison: compareModels(history.records, book, now),
    });
  } catch (err) {
    console.warn(`Reading AI usage failed: ${err instanceof Error ? err.message : String(err)}`);
    return NextResponse.json({ error: "Couldn't read usage. Try again." }, { status: 500 });
  }
}
