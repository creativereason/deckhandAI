import { handleSchedule } from "@vercel/schedules";
import { runDailySearch } from "@/lib/daily-search";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Run by Vercel Schedules (vercel.json). The schedule trigger leaves this function with no public
// address; anywhere else, proxy.ts asks for a session. It does nothing unless the daily search is on.
export const POST = handleSchedule(async (metadata) => {
  const outcome = await runDailySearch(metadata.scheduledAt);
  console.log(`Daily search: ${outcome}`);
});
