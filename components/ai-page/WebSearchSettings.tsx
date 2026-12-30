"use client";
import Link from "next/link";
import { Notice, SettingsLoading, SettingsStack } from "@/components/settings/SettingsSection";
import { useSearchSettings } from "@/components/settings/SearchCompanies";
import { SearchService } from "@/components/settings/SearchService";
import { useCapabilities } from "@/components/use-capabilities";
import { FIND_JOBS_HREF } from "@/lib/board-view";

export default function WebSearchSettings() {
  const capabilities = useCapabilities();
  const { loading, provider, preferredSource, saveSource, saving } = useSearchSettings();
  if (loading) return <SettingsLoading />;

  const braveSearch = capabilities?.braveSearch ?? false;
  // The server knows the model and base URL in use; Anthropic's search works with either.
  const own = capabilities?.ownSearch ?? (provider === "anthropic" ? "anthropic" : undefined);
  const source = preferredSource === "brave" && braveSearch ? "brave" : own;

  return (
    <SettingsStack>
      {capabilities && !capabilities.webSearch && (
        <Notice tone="warning" title="Web search isn't set up yet">
          Find jobs searches the web with an Anthropic, OpenAI or Grok key, on a model listed above. Anything else also needs BRAVE_SEARCH_API_KEY.
        </Notice>
      )}
      {own && source && capabilities && <SearchService braveSearch={braveSearch} own={own} source={source} saving={saving} onChange={(next) => void saveSource(next)} />}
      <p className="text-sm text-muted-foreground">Run searches and choose companies to watch in <Link href={FIND_JOBS_HREF} className="font-medium text-foreground underline underline-offset-4">Find jobs</Link>.</p>
    </SettingsStack>
  );
}
