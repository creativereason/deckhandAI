"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Code, Notice, SettingsSection } from "@/components/settings/SettingsSection";
import { mcpAddCommand } from "@/lib/agent-settings";
import { useJson } from "@/components/ai-page/use-json";
import { BotSearchSection } from "@/components/find-jobs/BotSearchSection";
import { activeBots } from "@/components/find-jobs/BotNames";

const linkClass = "font-medium text-foreground underline underline-offset-4";
const noSubscribe = () => () => {};

/** This install's address, read on the client; a placeholder while the page renders on the server. */
export function useOrigin(): string {
  return useSyncExternalStore(noSubscribe, () => window.location.origin, () => "https://YOUR-HOST");
}

export function botPrompt(titles: string[]): string {
  const what = titles.length > 0 ? `${titles.join(" or ")} roles` : "roles that match my target titles";
  return `Find open ${what} that fit my preferences, and add each one to my Deckhand inbox with add_pending_job.`;
}

export const claudeCodeCommand = (origin: string) => mcpAddCommand(origin, "dk_...");

/** How each kind of client sends the key. Claude's apps only take a fixed key with the Request headers option, which is in beta. */
function ClientSteps({ origin }: { origin: string }) {
  return (
    <ul className="mt-2 flex list-disc flex-col gap-2 pl-5">
      <li><strong className="font-medium">Claude Code:</strong> run <Code>{claudeCodeCommand(origin)}</Code> with your key in place of <Code>dk_...</Code>. AI &amp; bots &gt; Bots builds this command for you.</li>
      <li><strong className="font-medium">Claude on the web or desktop:</strong> in Customize &gt; Connectors, choose Add custom connector, enter the address, pick No sign-in and add the header <Code>authorization</Code> with the value <Code>Bearer dk_...</Code> under Request headers. Anthropic is still rolling Request headers out, so if your dialog doesn&apos;t show that section, use Claude Code for now.</li>
      <li><strong className="font-medium">Other bots:</strong> any MCP client that lets you set a request header works. Send <Code>Authorization: Bearer dk_...</Code> with each call.</li>
    </ul>
  );
}

/** With an active bot, the bot panel; with none, or if the list can't be read, the setup steps. */
export function BotCard({ agentApi, titles }: { agentApi?: boolean; titles: string[] }) {
  const agents = useJson<unknown>("/api/agents");
  if (agents.state === "loading") return null;
  const bots = agents.state === "ready" ? activeBots(agents.data) : [];
  if (bots.length > 0) return <BotSearchSection bots={bots} />;
  return <BotSetup agentApi={agentApi} titles={titles} />;
}

function BotSetup({ agentApi, titles }: { agentApi?: boolean; titles: string[] }) {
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
        <li>Add your bot in <Link href="/ai/bots" className={linkClass}>AI &amp; bots &gt; Bots</Link>. It starts out able to read your jobs and search targets and add to your inbox, nothing more.</li>
        <li>Add Deckhand to your bot. Its MCP address is <Code>{`${origin}/api/mcp`}</Code> and it takes the key as a request header, not a sign-in.<ClientSteps origin={origin} /></li>
        <li>Ask it to search, for example: <q>{botPrompt(titles)}</q></li>
      </ol>
      <p className="text-xs text-muted-foreground">The bot pays for its own searches. Jobs it adds wait in your inbox for you to triage.</p>
    </SettingsSection>
  );
}
