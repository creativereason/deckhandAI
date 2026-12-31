"use client";
import { useState } from "react";
import { ExternalLink, Search } from "lucide-react";
import CompanyLinkForm from "@/components/people/CompanyLinkForm";
import PeopleGroup from "@/components/people/PeopleGroup";
import { useCompanyFinder } from "@/components/people/use-company-finder";
import { useCompanyLink, type CompanyLinkState } from "@/components/people/use-company-link";
import { Button, buttonVariants } from "@/components/ui/button";
import { linkedInCompanyPage, peopleSearchUrl } from "@/lib/linkedin-company";
import { cityOf } from "@/lib/near-place";
import { companySearches, executiveRecruiterSearch, searchNear } from "@/lib/people-searches";
import { cn } from "@/lib/utils";

function SearchLink({ label, where, href }: { label: string; where: string; href: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" aria-label={`${label} ${where} (opens in a new tab)`}
      className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-auto min-h-8 max-w-full py-1 text-left whitespace-normal")}>
      <Search aria-hidden />{label}<ExternalLink aria-hidden />
    </a>
  );
}

/** Whether results are limited to the company, and the way to change that. */
function CompanyLimit({ company, link }: { company: string; link: CompanyLinkState }) {
  const [open, setOpen] = useState(false);
  const { finder, search } = useCompanyFinder(company);
  const { linkedIn } = link;
  // Changing a saved company doesn't search again until asked.
  const start = () => { setOpen(true); if (!linkedIn) search(); };
  if (linkedIn === undefined) return null;
  if (open) return <CompanyLinkForm company={company} link={link} finder={finder} onSearch={search} onClose={() => setOpen(false)} />;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      <p>
        {linkedIn
          ? <>Limited to people at <a className="underline" href={linkedInCompanyPage(linkedIn)} target="_blank" rel="noreferrer">{company} on LinkedIn<span className="sr-only"> (opens in a new tab)</span></a>.</>
          : `These search for the name "${company}", so people from other companies can show up.`}
      </p>
      <Button type="button" variant="ghost" size="sm" onClick={start}>{linkedIn ? "Change" : "Limit to this company"}</Button>
    </div>
  );
}

interface Props {
  role: string;
  reportsTo: string[];
  company: string;
  /** Where Find people is looking, or "" for anywhere. */
  near: string;
}

export default function LinkedInSearches({ role, reportsTo, company, near }: Props) {
  const link = useCompanyLink(company);
  const saved = link.linkedIn ?? null;
  const outside = executiveRecruiterSearch(role);
  return (
    <PeopleGroup title="Look yourself on LinkedIn" note={`Free. Opens in your own account.${near ? ` Each search includes "${cityOf(near)}".` : ""}`}>
      <div className="flex flex-wrap gap-2">
        {companySearches(role, reportsTo, !!saved).map((search) => (
          <SearchLink key={search.label} label={search.label} where={`at ${company}`} href={peopleSearchUrl(searchNear(search, near), company, saved)} />
        ))}
      </div>
      <CompanyLimit company={company} link={link} />
      {outside && (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-muted-foreground">Executive recruiters often work for outside firms, so this looks everywhere.</p>
          <SearchLink label={outside.label} where="at any company" href={peopleSearchUrl(outside, "", null)} />
        </div>
      )}
    </PeopleGroup>
  );
}
