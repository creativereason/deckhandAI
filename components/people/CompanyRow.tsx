"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Building2, Plus } from "lucide-react";
import { AskAIButton } from "@/components/ai/ai";
import PeopleTab, { type PeopleStart } from "@/components/people/PeopleTab";
import { companyJobs } from "@/components/people/company-jobs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ListRow } from "@/components/ui/list-row";
import type { Contact } from "@/lib/contacts";
import type { JobsData } from "@/lib/jobs";
import { contactsLine, notMessaged, rolesLine, type BoardCompany } from "@/lib/people-board";
import { cn } from "@/lib/utils";

interface Props {
  company: BoardCompany;
  board: JobsData;
  open: boolean;
  /** Filtered out. It stays mounted, so a search that is still running isn't lost. */
  hidden: boolean;
  canFind: boolean;
  onToggle: (key: string) => void;
  onContacts: (key: string, contacts: Contact[]) => void;
}

/** The pressed button can be replaced when the row opens or closes, so focus moves to the one now there. */
function useRowFocus(open: boolean) {
  const ref = useRef<HTMLSpanElement>(null);
  const was = useRef(open);
  useEffect(() => {
    if (was.current !== open && document.activeElement === document.body) ref.current?.querySelector("button")?.focus();
    was.current = open;
  }, [open]);
  return ref;
}

type ActionProps = Pick<Props, "company" | "open" | "canFind"> & { panelId: string; onOpen: (start?: PeopleStart) => void; onClose: () => void };

function Actions({ company: { company, contacts }, open, canFind, panelId, onOpen, onClose }: ActionProps) {
  if (open) return <Button variant="outline" size="sm" aria-expanded aria-controls={panelId} aria-label={`Close ${company}`} onClick={onClose}>Close</Button>;
  if (contacts.length) return <Button variant="outline" size="sm" aria-expanded={false} aria-label={`See contacts at ${company}`} onClick={() => onOpen()}>See contacts</Button>;
  return (
    <>
      <Button variant="outline" size="sm" aria-label={`Add someone at ${company}`} onClick={() => onOpen({ with: "add" })}><Plus aria-hidden />Add someone</Button>
      {canFind && <AskAIButton size="sm" aria-label={`Find people at ${company}`} onClick={() => onOpen({ with: "find" })}>Find people</AskAIButton>}
    </>
  );
}

function Panel({ company, board, start, onContacts }: Pick<Props, "company" | "board" | "onContacts"> & { start?: PeopleStart }) {
  const { key, jobs: [job] } = company;
  const report = useCallback((contacts: Contact[]) => onContacts(key, contacts), [key, onContacts]);
  return <PeopleTab company={company.company} job={job} jobs={companyJobs(board, job)} onContacts={report} start={start} />;
}

/** One company. Its people open right below it, so the person can go down the list without leaving it. */
export default function CompanyRow({ company, board, open, hidden, canFind, onToggle, onContacts }: Props) {
  const panelId = useId();
  const [start, setStart] = useState<PeopleStart>();
  const [opened, setOpened] = useState(false);
  const focusRef = useRowFocus(open);
  const waiting = notMessaged(company);
  const show = (next?: PeopleStart) => { setStart(next); setOpened(true); onToggle(company.key); };
  return (
    <>
      <ListRow
        stackActions
        className={cn(hidden && "hidden")}
        leading={<Building2 className="size-5" aria-hidden />}
        title={company.company}
        meta={rolesLine(company.jobs)}
        trailing={waiting > 0 && <Badge variant="warning">{`${waiting} not messaged`}</Badge>}
        actions={<span ref={focusRef} className="contents"><Actions company={company} open={open} canFind={canFind} panelId={panelId} onOpen={show} onClose={() => onToggle(company.key)} /></span>}
      >
        <p className="text-xs break-words text-muted-foreground">{contactsLine(company.contacts)}</p>
      </ListRow>
      {opened && (
        <li id={panelId} hidden={hidden || !open} aria-label={`People at ${company.company}`} className="border-b border-border bg-background p-4 last:border-b-0">
          <Panel company={company} board={board} start={start} onContacts={onContacts} />
        </li>
      )}
    </>
  );
}
