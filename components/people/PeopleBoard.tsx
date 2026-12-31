"use client";
import { useMemo, useState } from "react";
import CompanyRow from "@/components/people/CompanyRow";
import { inSentence } from "@/components/people/FindPeople";
import { useAllContacts } from "@/components/people/use-all-contacts";
import { useFindStatus } from "@/components/people/use-find-people";
import { FilterChip } from "@/components/ui/filter-chip";
import { ListGroup } from "@/components/ui/list-row";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import type { FindPeopleStatus } from "@/lib/found-people";
import type { JobsData } from "@/lib/jobs";
import { boardCompanies, matchesSearch, passesFilter, withContacts, type BoardCompany, type PeopleFilter } from "@/lib/people-board";

const FILTERS: { value: PeopleFilter; label: string }[] = [
  { value: "all", label: "All" }, { value: "none", label: "No contacts yet" }, { value: "not-messaged", label: "Not messaged" },
];

function useOpenRows() {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const toggle = (key: string) => setOpen((held) => (held.has(key) ? new Set([...held].filter((k) => k !== key)) : new Set([...held, key])));
  return { open, toggle };
}

function Filters({ active, onChange }: { active: PeopleFilter; onChange: (filter: PeopleFilter) => void }) {
  return (
    <div role="group" aria-label="Show" className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-medium text-muted-foreground">Show</span>
      {FILTERS.map(({ value, label }) => <FilterChip key={value} pressed={active === value} onPressedChange={() => onChange(value)}>{label}</FilterChip>)}
    </div>
  );
}

function Footer({ status }: { status: FindPeopleStatus | null }) {
  const cost = status?.available && status.estimateUsd ? ` Finding people usually costs ${inSentence(status.estimateUsd)} a company.` : "";
  return (
    <p className="text-xs text-muted-foreground">
      {`Companies where you have a prospect or an open application.${cost} Deckhand never guesses emails or signs in to LinkedIn. You send every message yourself.`}
    </p>
  );
}

const Boxed = ({ title, description }: { title: string; description: string }) => (
  <div className="rounded-lg border border-border bg-card"><EmptyState compact title={title} description={description} /></div>
);

type ListProps = { companies: BoardCompany[]; board: JobsData; search: string; canFind: boolean; onContacts: ReturnType<typeof useAllContacts>["replace"] };

function CompanyList({ companies, search, ...row }: ListProps) {
  const [filter, setFilter] = useState<PeopleFilter>("all");
  const { open, toggle } = useOpenRows();
  // An open company stays listed when adding someone means it no longer fits the filter.
  const shown = (company: BoardCompany) => matchesSearch(company, search) && (open.has(company.key) || passesFilter(company, filter));
  const none = !companies.some(shown);
  return (
    <>
      <Filters active={filter} onChange={setFilter} />
      {none && <Boxed title="No companies match" description="Try another search or filter." />}
      <ListGroup className={none ? "hidden" : undefined}>
        {companies.map((company) => <CompanyRow key={company.key} {...row} company={company} open={open.has(company.key)} hidden={!shown(company)} onToggle={toggle} />)}
      </ListGroup>
    </>
  );
}

/** Every company being pursued and the person's contacts at each, in one list. */
export default function PeopleBoard({ board, search }: { board: JobsData; search: string }) {
  const { loaded, replace, reload } = useAllContacts();
  const status = useFindStatus();
  const companies = useMemo(() => boardCompanies(board), [board]);
  if (loaded.state === "loading") return <LoadingState compact label="Loading contacts" />;
  if (loaded.state === "failed") return <ErrorState compact description="Couldn't load your contacts." onRetry={reload} />;
  if (loaded.state === "not-set-up") return <p role="note" className="rounded-md bg-muted p-3 text-sm">Contacts aren&apos;t set up yet. Apply the contacts database update, then reload.</p>;
  if (!companies.length) return <Boxed title="No companies yet" description="Companies show up here once you have a prospect or an open application." />;
  return (
    <section aria-label="People by company" className="flex flex-col gap-4">
      <CompanyList companies={withContacts(companies, loaded.contacts)} board={board} search={search} canFind={status?.available === true} onContacts={replace} />
      <Footer status={status} />
    </section>
  );
}
