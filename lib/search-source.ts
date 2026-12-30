// Which service runs Find jobs searches. Client-safe, so the wizard, Settings and the server agree.
import { modelsFor } from "@/lib/ai-models";
import { billingProvider } from "@/lib/usage";

/** An AI provider whose own web search Deckhand can use with the person's AI key. */
export type OwnSearch = "anthropic" | "openai" | "grok";
export type SearchSource = OwnSearch | "brave";

/** How each service is named on screen: who bills it, and what does the searching. */
export const SEARCH_NAMES: Record<OwnSearch, { company: string; ai: string }> = {
  anthropic: { company: "Anthropic", ai: "Claude" },
  openai: { company: "OpenAI", ai: "OpenAI" },
  grok: { company: "xAI", ai: "Grok" },
};

export interface SearchAi {
  provider: string;
  model?: string;
  baseUrl?: string | null;
}

// Gemini is left out on purpose: Google's grounding terms don't allow collecting or storing the links.
const isResponsesProvider = (provider: string): provider is "openai" | "grok" => provider === "openai" || provider === "grok";

/** These searches go to the provider's own server, so a key for another server must not be sent. */
const isOfficial = ({ provider, baseUrl }: SearchAi) => billingProvider(provider, baseUrl) === provider;

const canSearch = ({ provider, model }: SearchAi) => modelsFor(provider).some((m) => m.id === model && m.webSearch);

export function ownSearch(ai: SearchAi): OwnSearch | null {
  if (ai.provider === "anthropic") return "anthropic";
  return isResponsesProvider(ai.provider) && isOfficial(ai) && canSearch(ai) ? ai.provider : null;
}

/** The label of a model to switch to, when only the chosen model stands in the way. */
export function modelToPick(ai: SearchAi): string | undefined {
  if (!isResponsesProvider(ai.provider) || !isOfficial(ai) || canSearch(ai)) return undefined;
  return modelsFor(ai.provider).find((m) => m.webSearch)?.label;
}

interface SearchSetup extends SearchAi {
  /** BRAVE_SEARCH_API_KEY is set on this install. */
  braveSearch: boolean;
  /** The saved choice. Only "brave" changes anything, and only when its key exists. */
  preferred?: SearchSource;
}

/** The provider's own search unless Brave was chosen and still works; otherwise Brave or nothing. */
export function chooseSearchSource({ braveSearch, preferred, ...ai }: SearchSetup): SearchSource | null {
  if (preferred === "brave" && braveSearch) return "brave";
  return ownSearch(ai) ?? (braveSearch ? "brave" : null);
}
