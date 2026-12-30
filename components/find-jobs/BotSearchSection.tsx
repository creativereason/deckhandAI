"use client";
import Link from "next/link";
import { Plus } from "lucide-react";
import type { AgentRecord } from "@/lib/agents";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useJson } from "@/components/ai-page/use-json";
import { BotDayTotals } from "@/components/find-jobs/BotDayTotals";
import { BotInstructions } from "@/components/find-jobs/BotInstructions";
import { activityBots, botNamesLabel } from "@/components/find-jobs/BotNames";

const linkClass = "font-medium text-foreground underline underline-offset-4";

/** Shown when at least one bot is active. Numbers appear only when the activity is known. */
export function BotSearchSection({ bots }: { bots: AgentRecord[] }) {
  const activity = useJson<unknown>("/api/agents/activity");
  const known = activity.state === "ready" ? activityBots(activity.data) : null;
  return (
    <SettingsSection
      title={`${botNamesLabel(bots.map((bot) => bot.name))} can search for you`}
      description="Each runs on its own plan and schedule. Deckhand combines what they find and removes repeats."
      actions={<Link href="/ai/bots" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}><Plus aria-hidden />Add a bot</Link>}
    >
      {known && <BotDayTotals bots={known} />}
      <BotInstructions />
      <div className="flex gap-4 text-sm">
        <Link href="/ai/who-does-what" className={linkClass}>See who does what</Link>
        <Link href="/ai/bots" className={linkClass}>Manage your bots</Link>
      </div>
    </SettingsSection>
  );
}
