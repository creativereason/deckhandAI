"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Code, Notice, SettingsSection } from "@/components/settings/SettingsSection";

const linkClass = "font-medium text-foreground underline underline-offset-4";
const noSubscribe = () => () => {};

/** This install's address, read on the client; a placeholder while the page renders on the server. */
function useOrigin(): string {
  return useSyncExternalStore(noSubscribe, () => window.location.origin, () => "https://YOUR-HOST");
}

export function botPrompt(titles: string[]): string {
  const what = titles.length > 0 ? `${titles.join(" or ")} roles` : "roles that match my target titles";
  return `Find open ${what} that fit my preferences, and add each one to my Deckhand inbox with add_pending_job.`;
}

export function BotCard({ agentApi, titles }: { agentApi?: boolean; titles: string[] }) {
  const origin = useOrigin();
  return (
    <SettingsSection
      title="Or use your own bot"
      description="Skip Deckhand's token use. A bot you already pay for, like Claude, Grok or Muse, can search on its own schedule and add jobs to your inbox over MCP."
    >
      {agentApi === false && (
        <Notice tone="warning" title="Bots need the Supabase data backend">
          <p>This install keeps its data in GitHub, and the agent API needs Supabase. The one-click deploy sets Supabase up, and the README&apos;s deploy section has the steps.</p>
        </Notice>
      )}
      <ol className="flex list-decimal flex-col gap-3 pl-5 text-sm">
        <li>Create an agent key in <Link href="/settings/agents" className={linkClass}>Settings &gt; Agents</Link>. The default scopes let a bot read your jobs and add to your inbox, nothing more.</li>
        <li>In your bot&apos;s MCP settings, add a server with the URL <Code>{`${origin}/api/mcp`}</Code> and send the key as the header <Code>Authorization: Bearer dk_...</Code>. For Claude Code, Settings &gt; Agents builds the command for you.</li>
        <li>Ask it to search, for example: <q>{botPrompt(titles)}</q></li>
      </ol>
      <p className="text-xs text-muted-foreground">The bot pays for its own searches. Jobs it adds wait in your inbox for you to triage.</p>
    </SettingsSection>
  );
}
