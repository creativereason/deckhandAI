import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { AiBadge, BotBadge, YouBadge } from "@/components/ai-page/badges";
import OverviewCards from "@/components/ai-page/OverviewCards";

const FLOW = [
  { title: "Find", does: "Searches Indeed and the web, writes a summary", who: <BotBadge /> },
  { title: "Check", does: "Removes jobs you already track", who: <Badge variant="outline">Deckhand, no AI</Badge> },
  { title: "Score", does: "Rates the fit and says why", who: <AiBadge /> },
  { title: "Decide", does: "Keep or pass in your Inbox", who: <YouBadge /> },
  { title: "Apply", does: "Resume, letter and interview prep", who: <AiBadge /> },
];

function Flow() {
  return (
    <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {FLOW.map((step, i) => (
        <li key={step.title}>
          <Card className="h-full justify-between gap-6">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <CardTitle>{step.title}</CardTitle>
                {i < FLOW.length - 1 && <ArrowRight className="size-4 text-muted-foreground" aria-hidden />}
              </div>
              <p className="text-sm text-muted-foreground">{step.does}</p>
            </div>
            <div className="flex">{step.who}</div>
          </Card>
        </li>
      ))}
    </ol>
  );
}

export default function Overview() {
  return (
    <>
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">How a job moves through Deckhand</h2>
        <p className="text-sm text-muted-foreground">Any of your bots can bring jobs in. Deckhand keeps one list, sorts it and helps you apply.</p>
      </div>
      <Flow />
      <OverviewCards />
      <p className="text-sm text-muted-foreground">Not sure what needs an AI key? <Link href="/ai/who-does-what" className="font-medium text-foreground underline underline-offset-4">See who does what</Link></p>
    </>
  );
}
