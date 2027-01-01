import { Building2, ExternalLink } from "lucide-react";
import type { Finder } from "@/components/people/use-company-finder";
import { Button } from "@/components/ui/button";
import { ListGroup, ListRow } from "@/components/ui/list-row";
import { LoadingState } from "@/components/ui/states";
import type { CompanyCandidate } from "@/lib/find-linkedin-company";
import { linkedInCompanyPage } from "@/lib/linkedin-company";

interface Props {
  company: string;
  finder: Finder;
  busy: boolean;
  /** Every match, instead of only the best one. */
  showAll: boolean;
  onPick: (page: string) => void;
}

type MatchProps = { candidate: CompanyCandidate; only: boolean; busy: boolean; onPick: (page: string) => void };

function Match({ candidate, only, busy, onPick }: MatchProps) {
  const page = linkedInCompanyPage(candidate.linkedIn);
  const label = only ? "Yes, use this" : "Use this";
  return (
    <ListRow stackActions leading={<Building2 className="size-5" aria-hidden />} title={candidate.name}
      actions={<Button type="button" size="sm" variant={only ? "default" : "outline"} disabled={busy} aria-label={`${label}: ${candidate.name}, ${candidate.linkedIn}`} onClick={() => onPick(page)}>{label}</Button>}>
      {candidate.about && <p className="text-sm break-words text-muted-foreground">{candidate.about}</p>}
      <a href={page} target="_blank" rel="noreferrer" aria-label={`linkedin.com/company/${candidate.linkedIn} (opens in a new tab)`} className="inline-flex items-center gap-1 self-start text-xs break-all text-muted-foreground underline underline-offset-4">
        linkedin.com/company/{candidate.linkedIn}<ExternalLink className="size-3" aria-hidden />
      </a>
    </ListRow>
  );
}

/** What the web search found, best match first, for the person to confirm. */
export default function CompanyMatches({ company, finder, busy, showAll, onPick }: Props) {
  if (finder.state === "idle") return null;
  if (finder.state === "searching") return <LoadingState compact label={`Looking for ${company} on LinkedIn`} />;
  if (finder.state === "failed") return <p role="status" className="text-sm text-muted-foreground">{finder.message}</p>;
  if (!finder.candidates.length) return <p role="status" className="text-sm text-muted-foreground">{`Couldn't find ${company}'s LinkedIn page. Paste the link instead.`}</p>;
  const shown = showAll ? finder.candidates : finder.candidates.slice(0, 1);
  return <ListGroup>{shown.map((candidate) => <Match key={candidate.linkedIn} candidate={candidate} only={!showAll} busy={busy} onPick={onPick} />)}</ListGroup>;
}
