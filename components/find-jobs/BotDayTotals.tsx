import type { BotActivity } from "@/components/ai-page/bot-activity-types";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { botRowText, dayTotals } from "@/components/find-jobs/BotNames";

const Tile = ({ value, label }: { value: number; label: string }) => (
  <li className="flex flex-col gap-1 rounded-md border border-border p-3">
    <span className="text-xl font-semibold tabular-nums">{value}</span>
    <span className="text-sm text-muted-foreground">{label}</span>
  </li>
);

/** Four numbers over every bot's last day, then one row per bot. Only shown when the activity is known. */
export function BotDayTotals({ bots }: { bots: BotActivity[] }) {
  const totals = dayTotals(bots);
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-medium">In the last day</h3>
      <ol className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile value={totals.found} label="found" />
        <Tile value={totals.repeats} label="repeats removed" />
        <Tile value={totals.added} label="added to your Inbox" />
        <Tile value={totals.scored} label="scored" />
      </ol>
      <ListGroup>
        {bots.map((bot) => (
          <ListRow key={bot.agentId} title={bot.name} trailing={botRowText(bot.day)} />
        ))}
      </ListGroup>
    </div>
  );
}
