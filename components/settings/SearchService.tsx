"use client";
// AI & bots > Setup: who runs Find jobs searches. Only a key that can search (Anthropic, OpenAI or
// Grok) has a choice. Every other setup uses Brave.
import { Code, SettingsSection } from "@/components/settings/SettingsSection";
import { RadioGroup, RadioItem } from "@/components/ui/radio-group";
import { searchPriceLabel } from "@/lib/ai-models";
import { SEARCH_NAMES, type OwnSearch, type SearchSource } from "@/lib/search-source";

interface Props {
  braveSearch: boolean;
  /** The provider whose own search the AI key can use. */
  own: OwnSearch;
  source: SearchSource;
  saving: boolean;
  onChange: (source: SearchSource) => void;
}

const ownPrice = (own: OwnSearch) => `${searchPriceLabel(own)}, plus tokens for the pages it reads.`;
const bravePrice = `${searchPriceLabel("brave")}, plus tokens to read the results.`;
// Brave is the cheaper choice only where the AI's own search costs more per search.
const braveLead = (own: OwnSearch) => (own === "grok" ? "Works" : "Costs less, but works");

function ServiceChoice({ own, source, saving, onChange }: Omit<Props, "braveSearch">) {
  const { company, ai } = SEARCH_NAMES[own];
  return (
    <RadioGroup aria-label="Search service" value={source} onValueChange={(v) => onChange(v as SearchSource)} disabled={saving} className="grid gap-2 @3xl:grid-cols-2">
      <RadioItem value={own} label={company} description={`${ai} searches and reads the pages it finds. ${ownPrice(own)}`} />
      <RadioItem value="brave" label="Brave" description={`${braveLead(own)} from short previews, so it can miss details or include closed jobs. ${bravePrice}`} />
    </RadioGroup>
  );
}

export function SearchService({ braveSearch, ...choice }: Props) {
  const { company, ai } = SEARCH_NAMES[choice.own];
  return (
    <SettingsSection title="Search service" description="Who searches the web when you run Find jobs.">
      {braveSearch ? <ServiceChoice {...choice} /> : (
        <p className="text-sm text-muted-foreground">
          {ai} searches with your {company} key: {ownPrice(choice.own)} To choose Brave instead ({searchPriceLabel("brave")}), add <Code>BRAVE_SEARCH_API_KEY</Code> to your environment variables, then redeploy or restart.
        </p>
      )}
    </SettingsSection>
  );
}
