import type { ReactNode } from "react";
import { Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { linkedInCompanyPage } from "@/lib/linkedin-company";

interface Props {
  company: string;
  /** null: not saved yet. undefined: still loading, or can't be saved here. */
  linkedIn: string | null | undefined;
  onChoose: () => void;
  /** The search for everyone at the saved company. */
  everyone: ReactNode;
}

/** Whether the searches are limited to the company, and the way to change that. */
export default function CompanyLimit({ company, linkedIn, onChoose, everyone }: Props) {
  if (linkedIn === undefined) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
      <div className="flex min-w-0 flex-1 basis-64 items-start gap-3">
        <Building2 className="mt-1 size-5 shrink-0 text-muted-foreground" aria-hidden />
        <div className="flex min-w-0 flex-col gap-1 text-sm">
          {linkedIn
            ? <a className="self-start font-medium break-words underline underline-offset-4" href={linkedInCompanyPage(linkedIn)} target="_blank" rel="noreferrer">{company} on LinkedIn<span className="sr-only"> (opens in a new tab)</span></a>
            : <p className="font-medium break-words">{`Searching for the name "${company}"`}</p>}
          <p className="text-muted-foreground">{linkedIn ? "Recruiter and leader searches show only people who work there." : "People from other companies can show up."}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {everyone}
        <Button type="button" variant={linkedIn ? "ghost" : "outline"} size="sm" onClick={onChoose}>{linkedIn ? "Change company" : "Limit to this company"}</Button>
      </div>
    </div>
  );
}
