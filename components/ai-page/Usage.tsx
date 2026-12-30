"use client";
import { useState } from "react";
import { BarChart3 } from "lucide-react";
import BraveUsage from "@/components/ai-page/BraveUsage";
import ModelCompare from "@/components/ai-page/ModelCompare";
import ModelPrices from "@/components/ai-page/ModelPrices";
import { useJson } from "@/components/ai-page/use-json";
import UsageEstimate from "@/components/ai-page/UsageEstimate";
import UsageMonth from "@/components/ai-page/UsageMonth";
import UsageWorkers from "@/components/ai-page/UsageWorkers";
import type { UsageHistoryReply, UsageReply } from "@/components/ai-page/usage-types";
import { Notice } from "@/components/settings/SettingsSection";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";

function History({ usage }: { usage: UsageHistoryReply }) {
  const { month, estimate, brave, comparison } = usage;
  if (month.features.length === 0 && !estimate) {
    return (
      <>
        <Card padding="none"><EmptyState compact icon={<BarChart3 />} title="No AI use recorded yet" description="Costs show here after you use Deckhand's AI." /></Card>
        <BraveUsage brave={brave} />
        <ModelPrices />
      </>
    );
  }
  return (
    <div className="grid items-start gap-6 @4xl:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-6">
        <UsageMonth month={month} />
        {estimate && <UsageEstimate estimate={estimate} soFarUsd={month.costUsd} />}
        <BraveUsage brave={brave} />
      </div>
      <ModelCompare comparison={comparison} />
    </div>
  );
}

function Unavailable({ message }: { message: string }) {
  return (
    <>
      <Notice><p>{message}</p></Notice>
      <ModelPrices />
    </>
  );
}

function UsageBody({ onRetry }: { onRetry: () => void }) {
  const loaded = useJson<UsageReply>("/api/usage");
  const estimate = loaded.state === "ready" && loaded.data.available ? loaded.data.estimate : null;
  return (
    <>
      <UsageWorkers estimate={estimate} />
      {loaded.state === "loading" && <LoadingState label="Loading usage" />}
      {loaded.state === "failed" && <ErrorState title="Couldn't load usage" onRetry={onRetry} />}
      {loaded.state === "ready" && (loaded.data.available ? <History usage={loaded.data} /> : <Unavailable message={loaded.data.message} />)}
    </>
  );
}

export default function Usage() {
  // A new key starts the load again.
  const [attempt, setAttempt] = useState(0);
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">Costs are estimates in US dollars. Your provider&apos;s bill is the real number. Bots use their own accounts, so their work isn&apos;t in these numbers.</p>
      <UsageBody key={attempt} onRetry={() => setAttempt((n) => n + 1)} />
    </div>
  );
}
