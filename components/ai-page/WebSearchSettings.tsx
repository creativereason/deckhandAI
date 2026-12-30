"use client";
import Link from "next/link";
import { Notice, SettingsLoading, SettingsStack } from "@/components/settings/SettingsSection";
import { useSearchSettings } from "@/components/settings/SearchCompanies";
import { SearchService } from "@/components/settings/SearchService";
import { useCapabilities } from "@/components/use-capabilities";
import { FIND_JOBS_HREF } from "@/lib/board-view";
import { chooseSearchSource } from "@/lib/search-source";

export default function WebSearchSettings() {
  const capabilities = useCapabilities();
  const { loading, provider, preferredSource, saveSource, saving } = useSearchSettings();
  if (loading) return <SettingsLoading />;

  const braveSearch = capabilities?.braveSearch ?? false;
  const source = provider === "anthropic" && chooseSearchSource({ provider, braveSearch, preferred: preferredSource });

  return (
    <SettingsStack>
      {capabilities && !capabilities.webSearch && (
        <Notice tone="warning" title="Web search isn't set up yet">
          Find jobs searches the web with an Anthropic key. Other AI providers also need BRAVE_SEARCH_API_KEY. You can change the provider above.
        </Notice>
      )}
      {capabilities && source && <SearchService braveSearch={braveSearch} source={source} saving={saving} onChange={(next) => void saveSource(next)} />}
      <p className="text-sm text-muted-foreground">Run searches and choose target companies in <Link href={FIND_JOBS_HREF} className="font-medium text-foreground underline underline-offset-4">Find jobs</Link>.</p>
    </SettingsStack>
  );
}
