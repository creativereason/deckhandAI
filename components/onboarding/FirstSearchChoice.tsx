"use client";
import { Checkbox } from "@/components/ui/checkbox";
import { searchPriceLabel } from "@/lib/ai-models";
import type { FirstSearchOffer } from "@/lib/first-search";
import { SEARCH_NAMES } from "@/lib/search-source";

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function firstSearchCost(offer: FirstSearchOffer): string {
  const searches = count(offer.searches, "search", "searches");
  if (offer.source !== "brave") {
    const { company, ai } = SEARCH_NAMES[offer.source];
    // xAI limits rounds of searching, not the number of searches.
    const most = offer.source === "grok" ? "usually up to" : "up to";
    return `Deckhand runs ${searches} from your target titles with your ${company} key. That's ${most} ${count(offer.maxWebSearches, "web search", "web searches")}, which ${company} bills at ${searchPriceLabel(offer.source)}, plus the pages ${ai} reads as input tokens.`;
  }
  return `Deckhand runs ${searches} on Brave from your target titles, and your AI key reads the results for a few thousand tokens each. Brave charges ${searchPriceLabel("brave")}.`;
}

/** The wizard's yes-or-no on running a first search. Off until the person ticks it, since it spends on their key. */
export function FirstSearchChoice({ offer, checked, onChange }: { offer: FirstSearchOffer; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <div className="flex flex-col gap-1 rounded-md border border-border p-3">
      <Checkbox label="Run my first job search when I finish" checked={checked} onCheckedChange={onChange} />
      <p className="text-xs text-muted-foreground">{firstSearchCost(offer)} New jobs land in your Inbox, and you can run more from its Find jobs tab.</p>
    </div>
  );
}
