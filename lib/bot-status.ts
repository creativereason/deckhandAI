// Whether a bot is working, quiet or unused, from when it last checked in. Pure, so the
// bot screens and the Overview card agree and the rule is tested once.

export type BotStatus = "unused" | "working" | "quiet";

const DAY_MS = 24 * 60 * 60 * 1000;

/** A bot that checked in this recently counts as working. The edge itself (exactly 3 days) is working. */
export const WORKING_WINDOW_DAYS = 3;
const WORKING_WINDOW_MS = WORKING_WINDOW_DAYS * DAY_MS;

function checkedInAt(lastUsedAt: string | null | undefined): number | null {
  if (!lastUsedAt) return null;
  const time = Date.parse(lastUsedAt);
  return Number.isNaN(time) ? null : time;
}

export function botStatus(lastUsedAt: string | null | undefined, now: Date): BotStatus {
  const time = checkedInAt(lastUsedAt);
  if (time === null) return "unused";
  return now.getTime() - time <= WORKING_WINDOW_MS ? "working" : "quiet";
}

/** Whole days since the last check-in, or null when there has been none. */
export function daysSince(lastUsedAt: string | null | undefined, now: Date): number | null {
  const time = checkedInAt(lastUsedAt);
  if (time === null) return null;
  return Math.floor((now.getTime() - time) / DAY_MS);
}

/** "Today, 6:10 AM", "Yesterday", "4 days ago", or "Never". Calendar days, in the viewer's time zone. */
export function checkInText(lastUsedAt: string | null | undefined, now: Date): string {
  const time = checkedInAt(lastUsedAt);
  if (time === null) return "Never";
  const when = new Date(time);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (when.toDateString() === now.toDateString()) {
    return `Today, ${when.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
  }
  if (when.toDateString() === yesterday.toDateString()) return "Yesterday";
  const days = daysSince(lastUsedAt, now) ?? 0;
  return days === 1 ? "1 day ago" : `${days} days ago`;
}
