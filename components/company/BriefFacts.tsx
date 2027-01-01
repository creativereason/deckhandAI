import SourceLink, { shortDate } from "@/components/company/SourceLink";
import type { BriefFact, CompanyBrief } from "@/lib/company-brief-types";

const NotFound = () => <dd className="text-sm text-muted-foreground">Not found</dd>;
const Value = ({ children }: { children: React.ReactNode }) => <dd className="text-sm font-medium break-words">{children}</dd>;

const Term = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex min-w-0 flex-col gap-1"><dt className="text-xs text-muted-foreground">{label}</dt>{children}</div>
);

const sourceText = (fact: BriefFact) => [fact.sourceLabel, shortDate(fact.date)].filter(Boolean).join(", ");

function Fact({ label, fact, other, missing }: { label: string; fact: BriefFact | null; other?: BriefFact; missing?: string }) {
  return (
    <Term label={label}>
      {fact ? <Value>{fact.value}</Value> : <NotFound />}
      {fact && <dd><SourceLink url={fact.sourceUrl}>{sourceText(fact)}</SourceLink></dd>}
      {fact?.estimate && <dd className="text-xs text-muted-foreground">Estimate</dd>}
      {other && (
        <dd className="text-xs text-muted-foreground">
          {`Another source${other.estimate ? "'s estimate" : ""}: ${other.value}, `}<SourceLink url={other.sourceUrl}>{sourceText(other)}</SourceLink>
        </dd>
      )}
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
      <Fact label="Size" fact={brief.size} other={brief.otherSize} />
      <OpenRoles openRoles={brief.openRoles} careersUrl={brief.careersUrl} />
      <Fact label="Layoffs" fact={brief.layoffs} missing="That doesn't mean there were none." />
    </dl>
  );
}
