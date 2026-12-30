import type { BraveMonth, ModelComparison, MonthlyEstimate, MonthSummary } from "@/lib/usage-summary";

export interface UsageHistoryReply {
  available: true;
  month: MonthSummary;
  brave: BraveMonth;
  estimate: MonthlyEstimate | null;
  comparison: ModelComparison;
}

/** What GET /api/usage answers. */
export type UsageReply = UsageHistoryReply | { available: false; message: string };
