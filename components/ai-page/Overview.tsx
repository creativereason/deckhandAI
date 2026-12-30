"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { AiBadge, BotBadge, OffBadge, YouBadge } from "@/components/ai-page/badges";
import OverviewCards from "@/components/ai-page/OverviewCards";
import { useAiChoices } from "@/components/use-ai-choices";
import { workerFor } from "@/lib/ai-features";
import type { AppConfig } from "@/lib/config";

type Choices = Pick<AppConfig, "ai_features">;

/** Bots can always add jobs, so Deckhand's AI searching too means both badges. */
function findWho(config: Choices): ReactNode {
  return workerFor(config, "find-jobs") === "deckhand" ? <><AiBadge /><BotBadge /></> : <BotBadge />;
}

/** Deckhand's AI writes the summary only when summaries run by themselves. */
function findDoes(config: Choices): string {
  const writesSummary = workerFor(config, "summary") === "deckhand";
  return writesSummary ? "Searches Indeed and the web, writes a summary" : "Searches Indeed and the web";
}

function scoreWho(config: Choices): ReactNode {
  switch (workerFor(config, "score")) {
    case "bots": return <BotBadge />;
    case "ask": return <AiBadge />;
    case "off": return <OffBadge />;
    case "deckhand": return <AiBadge />;
  }
}

function scoreDoes(config: Choices): string {
  return workerFor(config, "score") === "ask" ? "Rates the fit when you ask" : "Rates the fit and says why";
}

function flowSteps(config: Choices): FlowStep[] {
  return [
    { title: "Find", does: findDoes(config), who: findWho(config) },
    { title: "Check", does: "Removes jobs you already track", who: <Badge variant="outline">Deckhand, no AI</Badge> },
    { title: "Score", does: scoreDoes(config), who: scoreWho(config) },
    { title: "Decide", does: "Keep or pass in your Inbox", who: <YouBadge /> },
    { title: "Apply", does: "Resume, letter and interview prep", who: <AiBadge /> },
  ];
}

interface FlowStep {
  title: string;
  does: string;
  who: ReactNode;
}

function Flow({ steps }: { steps: FlowStep[] }) {
  return (
    <ol className="grid gap-3 @md:grid-cols-2 @3xl:grid-cols-3 @5xl:grid-cols-5">
      {steps.map((step, i) => (
        <li key={step.title}>
          <Card className="h-full justify-between gap-6">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <CardTitle>{step.title}</CardTitle>
                {i < steps.length - 1 && <ArrowRight className="size-4 text-muted-foreground" aria-hidden />}
              </div>
              <p className="text-sm text-muted-foreground">{step.does}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">{step.who}</div>
          </Card>
        </li>
      ))}
    </ol>
  );
}

export default function Overview() {
  const steps = flowSteps(useAiChoices() ?? {});
  return (
    <>
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">How a job moves through Deckhand</h2>
        <p className="text-sm text-muted-foreground">Any of your bots can bring jobs in. Deckhand keeps one list, sorts it and helps you apply.</p>
      </div>
      <Flow steps={steps} />
      <OverviewCards />
      <p className="text-sm text-muted-foreground">Not sure what needs an AI key? <Link href="/ai/who-does-what" className="font-medium text-foreground underline underline-offset-4">See who does what</Link></p>
    </>
  );
}
