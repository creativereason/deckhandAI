import { usd } from "@/components/ai-page/money";
import PriceSources from "@/components/ai-page/PriceSources";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { useCapabilities } from "@/components/use-capabilities";
import type { BraveMonth } from "@/lib/usage-summary";

export default function BraveUsage({ brave }: { brave: BraveMonth }) {
  const hasKey = useCapabilities()?.braveSearch;
  if (brave.searches === 0 && !hasKey) return null;
  const beyond = brave.costBeyondCreditUsd;
  return (
    <SettingsSection title="Brave Search">
      <div className="flex flex-col gap-1 text-sm">
        <p>{brave.freeUsed.toLocaleString("en-US")} of about {brave.freeSearches.toLocaleString("en-US")} free searches used this month.</p>
        <p>Searches this month: {brave.searches.toLocaleString("en-US")}. Cost beyond the free credit: {beyond > 0 ? usd(beyond) : "none"}.</p>
        <p className="text-muted-foreground">{brave.note}</p>
      </div>
      <PriceSources sources={[brave]} />
    </SettingsSection>
  );
}
