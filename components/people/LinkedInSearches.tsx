"use client";
import { useState } from "react";
import { ExternalLink, Search } from "lucide-react";
import CompanyLimit from "@/components/people/CompanyLimit";
import CompanyLinkForm from "@/components/people/CompanyLinkForm";
import PeopleGroup from "@/components/people/PeopleGroup";
import { useCompanyFinder } from "@/components/people/use-company-finder";
import { useCompanyLink } from "@/components/people/use-company-link";
import { buttonVariants } from "@/components/ui/button";
import { isCompanyNumber, networkSearchUrl, peopleSearchUrl, type PeopleSearch } from "@/lib/linkedin-company";
import { cityOf } from "@/lib/near-place";
import { companySearches, EVERYONE, executiveRecruiterSearch, searchNear } from "@/lib/people-searches";
import { cn } from "@/lib/utils";

type LinkProps = { label: string; where: string; href: string };

function SearchLink({ label, where, href }: LinkProps) {
  return (
    <a href={href} target="_blank" rel="noreferrer" aria-label={`${label} ${where} (opens in a new tab)`}
      className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-auto min-h-8 max-w-full py-1 text-left whitespace-normal")}>
      <Search aria-hidden />{label}<ExternalLink aria-hidden />
    </a>
  );
}

function SearchGroup({ title, note, links }: { title: string; note?: string; links: LinkProps[] }) {
  return (
    <div role="group" aria-label={title} className="flex flex-col gap-2">
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-medium">{title}</h3>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{links.map((link) => <SearchLink key={link.label} {...link} />)}</div>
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

function knownNote(company: string, saved: string | null): string {
  const who = "Your connections, and people they could introduce you to.";
  if (saved && isCompanyNumber(saved)) return who;
  return `${who} If you change filters on LinkedIn, add ${company} under Current companies again.`;
}

function Searches({ role, reportsTo, company, near, saved }: Props & { saved: string | null }) {
  const { recruiters, leaders } = companySearches(role, reportsTo);
  const outside = executiveRecruiterSearch(role);
  const where = `at ${company}`;
  const city = near ? `Each search includes "${cityOf(near)}".` : undefined;
  const links = (searches: PeopleSearch[]) => searches.map((search) => ({ label: search.label, where, href: peopleSearchUrl(searchNear(search, near), company, saved) }));
  return (
    <>
      <SearchGroup title="People you know" note={knownNote(company, saved)} links={[
        { label: "Your connections", where, href: networkSearchUrl("connections", company, saved) },
        { label: "People your connections know", where, href: networkSearchUrl("introductions", company, saved) },
      ]} />
      <SearchGroup title="Recruiters" note={city} links={links(recruiters)} />
      <SearchGroup title="Who might lead this role" note={city} links={links(leaders)} />
      {outside && (
        <SearchGroup title="Recruiters at outside firms" note="Executive recruiters often work for outside firms, so this looks everywhere."
          links={[{ label: outside.label, where: "at any company", href: peopleSearchUrl(outside, "", null) }]} />
      )}
    </>
  );
}

/** Searches the person runs in their own LinkedIn account, or the choice of company while that is open. */
export default function LinkedInSearches(props: Props) {
  const { company } = props;
  const link = useCompanyLink(company);
  const { finder, search } = useCompanyFinder(company);
  const [choosing, setChoosing] = useState(false);
  const saved = link.linkedIn ?? null;
  // Changing a saved company doesn't search again until asked.
  const choose = () => { setChoosing(true); if (!saved) search(); };
  return (
    <PeopleGroup title="Look yourself on LinkedIn" note="Free. Each button opens a search in your own LinkedIn account.">
      {choosing
        ? <CompanyLinkForm company={company} link={link} finder={finder} onSearch={search} onClose={() => setChoosing(false)} />
        : (
          <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
            <CompanyLimit company={company} linkedIn={link.linkedIn} onChoose={choose}
              everyone={saved && <SearchLink label={EVERYONE.label} where={`at ${company}`} href={peopleSearchUrl(EVERYONE, company, saved)} />} />
            <Searches {...props} saved={saved} />
          </div>
        )}
    </PeopleGroup>
  );
}
