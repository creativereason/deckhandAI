// What the bot screens may show of GET /api/agents/activity. Anything not ready is "unavailable",
// never zero, so a failed request can't read as "no work done".
import type { BotActivity, BotActivityReply, WaitingWork } from "@/components/ai-page/bot-activity-types";
import type { Loaded } from "@/components/ai-page/use-json";

export type ActivityView =
  | { state: "loading" }
  | { state: "unavailable" }
  | { state: "ready"; bots: BotActivity[]; work: WaitingWork[] };

export function activityView(loaded: Loaded<BotActivityReply>): ActivityView {
  if (loaded.state === "loading") return { state: "loading" };
  if (loaded.state === "failed" || !loaded.data?.available) return { state: "unavailable" };
  // A reply without its lists shows the bots without numbers rather than crashing the page.
  return { state: "ready", bots: loaded.data.bots ?? [], work: loaded.data.work ?? [] };
}
