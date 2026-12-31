import { ExternalLink } from "lucide-react";
import { AskAIButton } from "@/components/ai/ai";
import { buttonVariants } from "@/components/ui/button";
import { linkedInHref } from "@/lib/contacts";
import { cn } from "@/lib/utils";

interface Props {
  person: { name: string; link: string };
  company: string;
  /** Left out when drafting isn't available. */
  onDraft?: () => void;
  /** For lists where "Draft a message" alone wouldn't say who it's for. */
  draftLabel?: string;
}

/** What you can do with anyone listed: draft a message, or open LinkedIn signed in as yourself. */
export default function PersonActions({ person, company, onDraft, draftLabel }: Props) {
  return (
    <>
      {onDraft && <AskAIButton size="sm" aria-label={draftLabel} onClick={onDraft}>Draft a message</AskAIButton>}
      <a className={cn(buttonVariants({ variant: "outline", size: "sm" }))} href={linkedInHref(person, company)} target="_blank" rel="noreferrer">
        LinkedIn<ExternalLink aria-hidden /><span className="sr-only">{` for ${person.name}, opens in a new tab`}</span>
      </a>
    </>
  );
}
