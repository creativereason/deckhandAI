"use client";
import { useState } from "react";
import BriefCards from "@/components/company/BriefCards";
import { useCompanyBrief, type CompanyBriefState } from "@/components/company/use-company-brief";
import { inSentence, useHeldFocus, useWebsiteForm } from "@/components/people/FindPeople";
import WebsiteForm from "@/components/people/WebsiteForm";
import { AskAIButton } from "@/components/ai/ai";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/ui/states";
import type { BriefRecord, BriefStatus } from "@/lib/company-brief-types";

const progress = (company: string) => `Researching ${company}. This can take a minute.`;

function offerText(estimateUsd: number | null): string {
  const cost = estimateUsd === null ? "" : ` Usually ${inSentence(estimateUsd)}.`;
  return `Looks up what the company does, its stage, size, any layoffs, recent news and open roles, with a link for each.${cost}`;
}

function Offer({ company, status, brief, jobId }: { company: string; status: BriefStatus; brief: CompanyBriefState; jobId?: string }) {
  const { running } = brief;
  return (
    <Card>
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold break-words">{`Research ${company}`}</h2>
        <p className="text-sm text-muted-foreground">{status.available ? offerText(status.estimateUsd) : status.reason}</p>
      </div>
      {status.available && jobId && (
        <AskAIButton className="self-start" loading={running.state === "researching"} focusableWhenDisabled onClick={() => brief.research()}>
          Research this company
        </AskAIButton>
      )}
    </Card>
  );
}

/** Progress, what went wrong, and what the last research cost. */
function RunNotes({ company, brief, formOpen }: { company: string; brief: CompanyBriefState; formOpen: boolean }) {
  const { running, lastRun } = brief;
  const cost = lastRun?.costUsd;
  return (
    <div aria-live="polite" className="flex flex-col gap-2 empty:hidden">
      {running.state === "researching" && !formOpen && <p className="text-sm text-muted-foreground">{progress(company)}</p>}
      {running.state === "failed" && !formOpen && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm font-medium text-destructive">{running.message}</p>
          <Button variant="outline" size="sm" onClick={() => brief.retry()}>Try again</Button>
        </div>
      )}
      {lastRun && !lastRun.saved && <p className="text-sm font-medium text-destructive">This brief couldn&apos;t be saved, so it will be gone when you leave this page.</p>}
      {lastRun?.foundNothing && running.state === "idle" && <p className="text-sm">Nothing found this time, so this is still the earlier brief.</p>}
      {cost !== undefined && cost !== null && running.state !== "researching" && (
        <p className="text-xs text-muted-foreground">{cost === 0 ? "This research had no charge" : `This research cost ${inSentence(cost)}`}</p>
      )}
    </div>
  );
}

type WrongProps = { company: string; brief: CompanyBriefState; form: ReturnType<typeof useWebsiteForm>; onNewBrief: () => void };

function AnotherCompanyForm({ company, brief, form, onNewBrief }: WrongProps) {
  const { close, finish } = form;
  const { running } = brief;
  const search = async (site: string) => {
    if (!(await brief.research(site))) return;
    finish();
    onNewBrief();
  };
  return (
    <WebsiteForm company={company} searching={running.state === "researching"} problem={running.state === "failed" ? running.message : undefined}
      hint="The research is limited to this company, and saved for its jobs." busyText={progress(company)} submitLabel="Research again"
      onSearch={search} onClose={close} />
  );
}

function WrongCompany(props: WrongProps) {
  const { company, brief, form } = props;
  const { open, buttonRef, show } = form;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <p>{`Not the right ${company}?`}</p>
        {!open && <Button ref={buttonRef} variant="ghost" size="sm" disabled={brief.running.state === "researching"} focusableWhenDisabled onClick={show}>Choose another company</Button>}
      </div>
      {open && <AnotherCompanyForm {...props} />}
    </>
  );
}

/** Focus stays in this part of the page, and a new brief is brought into view: the form that asked for it is below it. */
function useShownBrief(record: BriefRecord | null) {
  const ref = useHeldFocus(record);
  const showBrief = () => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView?.({ block: "start" });
  };
  return { ref, showBrief };
}

function Ready({ company, jobId, brief, status }: { company: string; jobId?: string; brief: CompanyBriefState; status: BriefStatus }) {
  const form = useWebsiteForm();
  const { open, finish } = form;
  const { ref, showBrief } = useShownBrief(brief.record);
  // An open website form would hide how a refresh went.
  const refresh = () => { finish(); brief.research(); };
  return (
    <div ref={ref} tabIndex={-1} className="flex scroll-mt-20 flex-col gap-4 outline-none">
      {brief.record
        ? <BriefCards company={company} record={brief.record} status={status} researching={brief.running.state === "researching"} onRefresh={refresh} />
        : <Offer company={company} status={status} brief={brief} jobId={jobId} />}
      <RunNotes company={company} brief={brief} formOpen={open} />
      {brief.record && status.available && jobId && <WrongCompany company={company} brief={brief} form={form} onNewBrief={showBrief} />}
    </div>
  );
}

/** True from the first time the tab is shown. The panel stays mounted, so nothing is asked for before then. */
function useOpened(active: boolean) {
  const [opened, setOpened] = useState(active);
  if (active && !opened) setOpened(true);
  return opened;
}

export default function CompanyTab({ company, jobId, active }: { company: string; jobId?: string; active: boolean }) {
  const opened = useOpened(active);
  const brief = useCompanyBrief(company, jobId, opened);
  const { loaded } = brief;
  if (!opened) return null;
  if (loaded.state === "loading") return <LoadingState label="Loading the company brief" compact />;
  if (loaded.state === "failed") return <ErrorState title="Couldn't load the company brief" description={loaded.message} onRetry={brief.reload} compact />;
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
      <div className="min-w-0 lg:col-span-3"><Ready company={company} jobId={jobId} brief={brief} status={loaded.status} /></div>
    </div>
  );
}
