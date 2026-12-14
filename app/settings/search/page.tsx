"use client";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Notice, SettingsLoading, SettingsSection, SettingsStack } from "@/components/settings/SettingsSection";
import { SearchCompanies, useSearchCompanies } from "@/components/settings/SearchCompanies";
import { useCapabilities } from "@/components/use-capabilities";
import { FIND_JOBS_HREF } from "@/lib/board-view";

export default function SearchSettings() {
  const capabilities = useCapabilities();
  const { loading, ...companies } = useSearchCompanies();
  if (loading) return <SettingsLoading />;

  return (
    <SettingsStack>
      {capabilities && !capabilities.webSearch && (
        <Notice tone="warning" title="Web search isn't set up yet">
          Find jobs searches the web with an Anthropic key. Other AI providers also need BRAVE_SEARCH_API_KEY. You can change the provider in AI Model.
        </Notice>
      )}
      <SettingsSection title="Search the web now" description="Runs your title and company searches. Find jobs shows what a run costs before it starts.">
        <div><Button nativeButton={false} render={<Link href={FIND_JOBS_HREF} />}>Open Find jobs</Button></div>
      </SettingsSection>
      <SearchCompanies {...companies} />
    </SettingsStack>
  );
}
