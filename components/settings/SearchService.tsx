"use client";
// Settings > Search: who runs Find jobs searches. Only an Anthropic key has a choice, since
// other providers can't search the web from Deckhand and always use Brave.
import { Code, SettingsSection } from "@/components/settings/SettingsSection";
import { RadioGroup, RadioItem } from "@/components/ui/radio-group";
import { searchPriceLabel } from "@/lib/ai-models";
import type { SearchSource } from "@/lib/search-source";

interface Props {
  braveSearch: boolean;
  source: SearchSource;
  saving: boolean;
  onChange: (source: SearchSource) => void;
}

const anthropicPrice = `${searchPriceLabel("anthropic")}, plus tokens for the pages it reads.`;
const bravePrice = `${searchPriceLabel("brave")}, plus tokens to read the results.`;

function ServiceChoice({ source, saving, onChange }: Omit<Props, "braveSearch">) {
  return (
    <RadioGroup aria-label="Search service" value={source} onValueChange={(v) => onChange(v as SearchSource)} disabled={saving}>
      <RadioItem value="anthropic" label="Anthropic" description={`Claude searches and reads the pages it finds. ${anthropicPrice}`} />
      <RadioItem value="brave" label="Brave" description={`Costs less, but works from short previews, so it can miss details or include closed jobs. ${bravePrice}`} />
    </RadioGroup>
  );
}

export function SearchService({ braveSearch, ...choice }: Props) {
  return (
    <SettingsSection title="Search service" description="Who searches the web when you run Find jobs.">
      {braveSearch ? <ServiceChoice {...choice} /> : (
        <p className="text-sm text-muted-foreground">
          Claude searches with your Anthropic key: {anthropicPrice} To choose Brave instead ({searchPriceLabel("brave")}), add <Code>BRAVE_SEARCH_API_KEY</Code> to your environment variables, then redeploy or restart.
        </p>
      )}
    </SettingsSection>
  );
}
