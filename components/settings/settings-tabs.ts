import type { AppCapabilities } from "@/lib/capabilities";

export interface SettingsTab {
  label: string;
  href: string;
}

const SCRAPING: SettingsTab = { label: "Scraping", href: "/settings/scraping" };

/**
 * The settings rail. Scraping shows when this install can run a browser. Until the capabilities
 * load, it shows only if it's the page open now, so the rail doesn't jump.
 */
export function settingsTabs(capabilities: AppCapabilities | null, pathname = ""): SettingsTab[] {
  const canScrape = capabilities?.scraping.canScrape ?? false;
  const showScraping = canScrape || pathname.startsWith(SCRAPING.href);
  return [
    { label: "Profile", href: "/settings" },
    ...(showScraping ? [SCRAPING] : []),
    { label: "Experience", href: "/settings/profile-ai" },
    { label: "Export Style", href: "/settings/export" },
  ];
}
