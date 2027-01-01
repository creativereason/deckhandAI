import SourceLink, { shortDate } from "@/components/company/SourceLink";
import type { BriefFact, CompanyBrief } from "@/lib/company-brief-types";

const NotFound = () => <dd className="text-sm text-muted-foreground">Not found</dd>;
const Value = ({ children }: { children: React.ReactNode }) => <dd className="text-sm font-medium break-words">{children}</dd>;

const Term = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex min-w-0 flex-col gap-1"><dt className="text-xs text-muted-foreground">{label}</dt>{children}</div>
);

function Fact({ label, fact, missing }: { label: string; fact: BriefFact | null; missing?: string }) {
  return (
    <Term label={label}>
      {fact ? <Value>{fact.value}</Value> : <NotFound />}
      {fact && <dd><SourceLink url={fact.sourceUrl}>{[fact.sourceLabel, shortDate(fact.date)].filter(Boolean).join(", ")}</SourceLink></dd>}
      {!fact && missing && <dd className="text-xs text-muted-foreground">{missing}</dd>}
    </Term>
  );
}

function OpenRoles({ openRoles, careersUrl }: Pick<CompanyBrief, "openRoles" | "careersUrl">) {
  if (!openRoles) {
    return (
      <Term label="Open roles">
        {careersUrl ? <dd className="text-sm"><SourceLink url={careersUrl} size="text-sm">See the careers page</SourceLink></dd> : <NotFound />}
      </Term>
    );
  }
  const { count, inArea, area, sourceUrl, sourceLabel } = openRoles;
  return (
    <Term label="Open roles">
      <Value>{area ? `${count}, ${inArea} in ${area}` : count}</Value>
      <dd><SourceLink url={sourceUrl}>{sourceLabel}</SourceLink></dd>
    </Term>
  );
}

export default function BriefFacts({ brief }: { brief: CompanyBrief }) {
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Fact label="Stage" fact={brief.stage} />
      <Fact label="Size" fact={brief.size} />
      <OpenRoles openRoles={brief.openRoles} careersUrl={brief.careersUrl} />
      <Fact label="Layoffs" fact={brief.layoffs} missing="That doesn't mean there were none." />
    </dl>
  );
}
