import type { AiFeatureChoices } from "@/lib/ai-features";

export interface CandidateConfig {
  name?: string;
  email?: string;
  phone?: string;
  website?: string;
  linkedin?: string;
}

export interface SalaryConfig {
  min_fte?: number;
  min_contract_hourly?: number;
}

export interface LocationsConfig {
  remote?: boolean;
  hybrid?: boolean;
  hub_city?: string;
  hub_state?: string;
  hub_zip?: string;
  hub_radius_miles?: number;
  /** The larger city people near the hub name on LinkedIn, when the hub is a suburb. */
  hub_metro?: string;
}

export interface PreferencesConfig {
  titles?: string[];
  salary?: SalaryConfig;
  locations?: LocationsConfig;
  open_to_contract?: boolean;
  hide_passed?: boolean;
  /** Things that rule a job out. Fit scoring reads both lists. */
  deal_breakers?: string[];
  avoid_companies?: string[];
}

export interface ScrapingConfig {
  schedule?: string;
}

export interface AiConfig {
  provider?: "anthropic" | "openai" | "ollama" | "gemini" | "grok" | "custom";
  model?: string;
  base_url?: string | null;
}

export interface ExportStyle {
  font?: string;
  accentColor?: string;
  bodyColor?: string;
  metaColor?: string;
  marginTopDxa?: number;
  marginBottomDxa?: number;
  marginLeftDxa?: number;
  marginRightDxa?: number;
  includePortfolioPassword?: boolean;
  stylePdfEnabled?: boolean;
}

export const DEFAULT_EXPORT_STYLE: Required<ExportStyle> = {
  font: "Calibri",
  accentColor: "#1E3A8A",
  bodyColor: "#374151",
  metaColor: "#6B7280",
  marginTopDxa: 864,
  marginBottomDxa: 864,
  marginLeftDxa: 1080,
  marginRightDxa: 1080,
  includePortfolioPassword: false,
  stylePdfEnabled: false,
};

export function resolveExportStyle(style?: ExportStyle): Required<ExportStyle> {
  return { ...DEFAULT_EXPORT_STYLE, ...style };
}

/** One saved web search. Groups of these live under `websearch_passes`. */
export interface WebSearchPassConfig {
  query?: string;
  scrapeGroup?: string;
}

/** A company Find jobs searches by name, kept on its careers site when one is given. */
export interface SearchCompanyConfig {
  company?: string;
  careers_url?: string;
}

export interface AppConfig {
  candidate?: CandidateConfig;
  preferences?: PreferencesConfig;
  websearch_passes?: Record<string, WebSearchPassConfig[]>;
  search_companies?: SearchCompanyConfig[];
  /** Who does each kind of AI work. Read it through lib/ai-features.ts. */
  ai_features?: AiFeatureChoices;
  /** Who runs Find jobs searches when the AI key can search and a Brave key is set. The AI when unset. */
  search_source?: "anthropic" | "openai" | "grok" | "brave";
  /** Deckhand runs Find jobs every weekday morning (Vercel only). Off unless the person turns it on. */
  daily_search?: boolean;
  scraping?: ScrapingConfig;
  ai?: AiConfig;
  export?: ExportStyle;
}

