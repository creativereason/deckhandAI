import type { AppCapabilities } from "@/lib/capabilities";

export interface SettingsTab {
  label: string;
  href: string;
}

const SCRAPING: SettingsTab = { label: "Scraping", href: "/settings/scraping" };
const SEARCH: SettingsTab = { label: "Search", href: "/settings/search" };

/**
 * The settings rail. Scraping shows when this install can run a browser; Search shows when it can
 * search the web, or whenever scraping is off, since Search is then the way to find jobs. Until the
 * capabilities load, a tab shows only if it's the page open now, so the rail doesn't jump.
 */
export function settingsTabs(capabilities: AppCapabilities | null, pathname = ""): SettingsTab[] {
  const canScrape = capabilities?.scraping.canScrape ?? false;
  const showScraping = canScrape || pathname.startsWith(SCRAPING.href);
  const showSearch = (capabilities ? capabilities.webSearch || !canScrape : false) || pathname.startsWith(SEARCH.href);
  return [
    { label: "Profile", href: "/settings" },
    ...(showScraping ? [SCRAPING] : []),
    ...(showSearch ? [SEARCH] : []),
    { label: "Experience", href: "/settings/profile-ai" },
    { label: "AI Setup", href: "/settings/model" },
    { label: "Export Style", href: "/settings/export" },
    { label: "Agents", href: "/settings/agents" },
  ];
}
