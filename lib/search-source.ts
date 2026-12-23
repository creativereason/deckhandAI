// Which service runs Find jobs searches. Client-safe, so the wizard, Settings and the server agree.
export type SearchSource = "anthropic" | "brave";

interface SearchSetup {
  provider: string;
  /** BRAVE_SEARCH_API_KEY is set on this install. */
  braveSearch: boolean;
  /** The saved choice. It only matters with an Anthropic key, since other providers can't search. */
  preferred?: SearchSource;
}

/** Anthropic searches with its own key unless Brave was chosen and still works; other providers need Brave. */
export function chooseSearchSource({ provider, braveSearch, preferred }: SearchSetup): SearchSource | null {
  if (provider !== "anthropic") return braveSearch ? "brave" : null;
  return preferred === "brave" && braveSearch ? "brave" : "anthropic";
}
