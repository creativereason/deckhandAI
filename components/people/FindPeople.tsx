"use client";
import { useEffect, useRef, useState } from "react";
import { aboutText } from "@/components/ai-page/money";
import FoundResults, { type FoundProps } from "@/components/people/FoundResults";
import LookNear, { useLookNear } from "@/components/people/LookNear";
import WebsiteForm from "@/components/people/WebsiteForm";
import { useFindPeople, type Found, type Search } from "@/components/people/use-find-people";
import { AskAIButton } from "@/components/ai/ai";
import { Button } from "@/components/ui/button";

type Near = ReturnType<typeof useLookNear>;

/** The search, with every run looking near the place shown. */
function useFinding(jobId: string | undefined, notes: string) {
  const finding = useFindPeople(jobId);
  const { status } = finding;
  const near = useLookNear(notes, status?.available ? (status.home ?? "") : "");
  return { ...finding, near, run: (site?: string) => finding.run({ site, near: near.place }), retry: () => finding.retry(near.place) };
}
type Finding = Omit<ReturnType<typeof useFindPeople>, "run" | "retry"> & { near: Near; run: (site?: string) => Promise<boolean>; retry: () => Promise<boolean> };

/** The shared amount wording, made to sit inside a sentence. */
export const inSentence = (amount: number) => aboutText(amount).replace(/^(About|No)\b/, (word) => word.toLowerCase());

function offerText(estimateUsd: number | null): string {
  const cost = estimateUsd === null ? "" : ` Usually ${inSentence(estimateUsd)}.`;
  return `Checks its team, leadership and careers pages, then the web, for recruiters and the people who lead this kind of work.${cost} Only people you add are saved.`;
}

function Progress({ search, company }: { search: Search; company: string }) {
  if (search.state !== "searching") return null;
  return <p role="status" className="text-sm text-muted-foreground">{`Looking for people at ${company}. This can take a minute.`}</p>;
}

const Failure = ({ message }: { message: string }) => <p role="alert" className="text-sm font-medium text-destructive">{message}</p>;

const Card = ({ children }: { children: React.ReactNode }) => (
  <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">{children}</div>
);

function Offer({ company, finding }: { company: string; finding: Finding }) {
  const { status, search } = finding;
  if (!status) return null;
  const failed = search.state === "failed";
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
          <h2 className="text-base font-semibold break-words">{`Find more people at ${company}`}</h2>
          <p className="text-sm text-muted-foreground">{status.available ? offerText(status.estimateUsd) : status.reason}</p>
        </div>
        {status.available && (
          <AskAIButton loading={search.state === "searching"} focusableWhenDisabled onClick={() => finding.retry()}>
            {failed ? "Try again" : "Find people"}
          </AskAIButton>
        )}
      </div>
      {status.available && <LookNear near={finding.near} disabled={search.state === "searching"} />}
      {search.state === "failed" && <Failure message={search.message} />}
      <Progress search={search} company={company} />
    </Card>
  );
}

function Nobody({ finding, formOpen }: { finding: Finding; formOpen: boolean }) {
  const { search: { state }, result } = finding;
  return (
    <Card>
      <p className="text-sm">{`No one turned up${result?.site ? ` using ${result.site}` : ""} with a source we could check. Try the LinkedIn searches below.`}</p>
      {state !== "failed" && !formOpen && (
        <Button variant="outline" size="sm" className="self-start" loading={state === "searching"} focusableWhenDisabled onClick={() => finding.retry()}>
          Search again
        </Button>
      )}
    </Card>
  );
}

/** Whether the website form is open, and focus back on its button when it is cancelled. */
function useWebsiteForm() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (!open && wasOpen.current) buttonRef.current?.focus();
    wasOpen.current = open;
  }, [open]);
  return { open, buttonRef, show: () => setOpen(true), close: () => setOpen(false), finish: () => { wasOpen.current = false; setOpen(false); } };
}

type FooterProps = { company: string; finding: Finding; form: ReturnType<typeof useWebsiteForm>; costUsd: number | null; onNewResults: () => void };

function Footer({ company, finding, form, costUsd, onNewResults }: FooterProps) {
  const { search } = finding;
  const searching = search.state === "searching";
  const { open, buttonRef, show, close, finish } = form;
  const searchSite = async (site: string) => {
    if (!(await finding.run(site))) return;
    finish();
    onNewResults();
  };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <div className="flex flex-wrap items-center gap-2">
          <p>{`Wrong ${company}?`}</p>
          {!open && <Button ref={buttonRef} variant="ghost" size="sm" disabled={searching} focusableWhenDisabled onClick={show}>Use its website</Button>}
        </div>
        {costUsd !== null && !searching && <p className="text-xs">{costUsd === 0 ? "This search had no charge" : `This search cost ${inSentence(costUsd)}`}</p>}
      </div>
      {open && <WebsiteForm company={company} searching={searching} problem={search.state === "failed" ? search.message : undefined} onSearch={searchSite} onClose={close} />}
    </>
  );
}

function Results({ finding, result, onNewResults, ...props }: FoundProps & { finding: Finding; result: Found; onNewResults: () => void }) {
  const form = useWebsiteForm();
  const { search } = finding;
  return (
    <>
      {result.people.length
        ? <FoundResults {...props} people={result.people} site={result.site} near={result.near} outdated={search.state === "searching"} onClear={finding.clear} />
        : <Nobody finding={finding} formOpen={form.open} />}
      {!form.open && <Progress search={search} company={props.company} />}
      {search.state === "failed" && !form.open && (
        <div className="flex flex-wrap items-center gap-3">
          <Failure message={search.message} />
          <Button variant="outline" size="sm" onClick={() => finding.retry()}>Try again</Button>
        </div>
      )}
      <Footer company={props.company} finding={finding} form={form} costUsd={result.costUsd} onNewResults={onNewResults} />
    </>
  );
}

/** When the offer or the results replace what had focus, focus stays in this part of the page. */
function useHeldFocus(result: Found | null) {
  const ref = useRef<HTMLDivElement>(null);
  const previous = useRef(result);
  useEffect(() => {
    if (previous.current !== result && document.activeElement === document.body) ref.current?.focus();
    previous.current = result;
  }, [result]);
  return ref;
}

/** The person already pressed Find people where this was opened, so it runs once without a second press. */
function useSearchNow(asked: boolean, finding: Finding) {
  const done = useRef(false);
  const ready = asked && finding.status?.available === true;
  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    if (finding.search.state === "idle") finding.run();
  }, [ready, finding]);
}

type Props = FoundProps & {
  searchNow?: boolean;
  /** The job's notes, which may say where it is. */
  notes: string;
  /** Where searches look, each time it changes. "" is anywhere. */
  onNear?: (place: string) => void;
};

/** A web search for people at the company. Nothing runs until asked, and nobody is saved until added. */
export default function FindPeople({ searchNow = false, notes, onNear, ...props }: Props) {
  const finding = useFinding(props.jobId, notes);
  const place = finding.status?.available ? finding.near.place : "";
  useEffect(() => onNear?.(place), [place, onNear]);
  useSearchNow(searchNow, finding);
  const ref = useHeldFocus(finding.result);
  // The new results are above the form that asked for them, often off screen.
  const showResults = () => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView?.({ block: "start" });
  };
  if (!finding.status || !props.jobId) return null;
  return (
    <div ref={ref} tabIndex={-1} className="flex scroll-mt-20 flex-col gap-3 outline-none">
      {finding.result
        ? <Results {...props} finding={finding} result={finding.result} onNewResults={showResults} />
        : <Offer company={props.company} finding={finding} />}
    </div>
  );
}
