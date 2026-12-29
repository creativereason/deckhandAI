"use client";
import { Checkbox } from "@/components/ui/checkbox";
import { searchPriceLabel } from "@/lib/ai-models";
import type { FirstSearchOffer } from "@/lib/first-search";

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function firstSearchCost(offer: FirstSearchOffer): string {
  const searches = count(offer.searches, "search", "searches");
  if (offer.source === "anthropic") {
    return `Deckhand runs ${searches} from your target titles with your Anthropic key. That's up to ${count(offer.maxWebSearches, "web search", "web searches")}, which Anthropic bills at ${searchPriceLabel("anthropic")}, plus the pages Claude reads as input tokens.`;
  }
  return `Deckhand runs ${searches} on Brave from your target titles, and your AI key reads the results for a few thousand tokens each. Brave charges ${searchPriceLabel("brave")}.`;
}

/** The wizard's yes-or-no on running a first search. Off until the person ticks it, since it spends on their key. */
export function FirstSearchChoice({ offer, checked, onChange }: { offer: FirstSearchOffer; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <div className="flex flex-col gap-1 rounded-md border border-border p-3">
      <Checkbox label="Run my first job search when I finish" checked={checked} onCheckedChange={onChange} />
      <p className="text-xs text-muted-foreground">{firstSearchCost(offer)} New jobs land in your Inbox, and you can run more from Find jobs in the menu.</p>
    </div>
  );
}
