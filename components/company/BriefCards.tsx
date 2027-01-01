import { RefreshCw } from "lucide-react";
import { usd } from "@/components/ai-page/money";
import BriefFacts from "@/components/company/BriefFacts";
import SourceLink, { shortDate } from "@/components/company/SourceLink";
import { AIInsight } from "@/components/ai/ai";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { BriefRecord, BriefStatus, CompanyBrief } from "@/lib/company-brief-types";
import { formatDay, localDay } from "@/lib/contacts";

interface Props {
  company: string;
  record: BriefRecord;
  status: BriefStatus;
  researching: boolean;
  onRefresh: () => void;
}

function Meta({ record, status, researching, onRefresh }: Omit<Props, "company">) {
  const day = localDay(new Date(record.researchedAt));
  const cost = status.available && status.estimateUsd !== null ? `, about ${usd(status.estimateUsd)}` : "";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p className="text-xs text-muted-foreground">{`Researched ${formatDay(day, localDay())}${record.site ? ` using ${record.site}` : ""}`}</p>
      {status.available && (
        <Button variant="outline" size="sm" loading={researching} focusableWhenDisabled onClick={onRefresh}>
          {!researching && <RefreshCw aria-hidden />}{`Refresh${cost}`}
        </Button>
      )}
    </div>
  );
}

function About({ about }: { about: CompanyBrief["about"] }) {
  if (!about) return <p className="text-sm text-muted-foreground">What the company does: Not found</p>;
  return (
    <AIInsight label="AI brief, from the sources below">
      <p>{about.text}</p>
      <ul className="mt-2 flex flex-wrap gap-3">
        {about.sources.map((source) => <li key={source.url}><SourceLink url={source.url}>{source.label}</SourceLink></li>)}
      </ul>
    </AIInsight>
  );
}

function News({ news }: { news: CompanyBrief["news"] }) {
  return (
    <Card>
      <CardHeader><CardTitle as="h2">Recent news</CardTitle></CardHeader>
      {news.length ? (
        <ul className="flex flex-col gap-3 text-sm">
          {news.map((item) => (
            <li key={item.value} className="flex flex-col gap-1">
              <span className="break-words">{item.value}</span>
              <SourceLink url={item.sourceUrl}>{[item.sourceLabel, shortDate(item.date)].filter(Boolean).join(", ")}</SourceLink>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted-foreground">Not found</p>}
    </Card>
  );
}

export default function BriefCards({ company, record, ...meta }: Props) {
  return (
    <>
      <Card>
        <CardHeader className="flex-wrap items-center">
          <CardTitle as="h2" className="break-words">{`About ${company}`}</CardTitle>
          <Meta record={record} {...meta} />
        </CardHeader>
        <CardContent className="gap-4">
          <About about={record.brief.about} />
          <BriefFacts brief={record.brief} />
        </CardContent>
      </Card>
      <News news={record.brief.news} />
    </>
  );
}
