"use client";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Notice, SettingsLoading, SettingsSection, SettingsStack } from "@/components/settings/SettingsSection";
import { SearchCompanies, useSearchSettings } from "@/components/settings/SearchCompanies";
import { SearchService } from "@/components/settings/SearchService";
import { useCapabilities } from "@/components/use-capabilities";
import { chooseSearchSource } from "@/lib/search-source";

export default function SearchSettings() {
  const capabilities = useCapabilities();
  const { loading, provider, preferredSource, saveSource, saving, companies, save } = useSearchSettings();
  if (loading) return <SettingsLoading />;

  const braveSearch = capabilities?.braveSearch ?? false;
  const source = provider === "anthropic" && chooseSearchSource({ provider, braveSearch, preferred: preferredSource });

  return (
    <SettingsStack>
      {capabilities && !capabilities.webSearch && (
        <Notice tone="warning" title="Web search isn't set up yet">
          Find jobs searches the web with an Anthropic key. Other AI providers also need BRAVE_SEARCH_API_KEY. You can change the provider in AI Setup.
        </Notice>
      )}
      <SettingsSection title="Search the web now" description="Runs your title and company searches. Find jobs shows what a run costs before it starts.">
        <div><Button nativeButton={false} render={<Link href="/find-jobs" />}>Open Find jobs</Button></div>
      </SettingsSection>
      {capabilities && source && <SearchService braveSearch={braveSearch} source={source} saving={saving} onChange={(next) => void saveSource(next)} />}
      <SearchCompanies companies={companies} saving={saving} save={save} />
    </SettingsStack>
  );
}
