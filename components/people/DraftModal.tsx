"use client";
import { toast } from "sonner";
import ModelRetiredNotice from "@/components/ModelRetiredNotice";
import type { DraftState } from "@/components/people/use-draft";
import { Button } from "@/components/ui/button";
import { Modal, ModalContent } from "@/components/ui/modal";
import { LoadingState } from "@/components/ui/states";
import { Textarea } from "@/components/ui/textarea";

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Copied to clipboard");
  } catch {
    toast.error("Couldn't copy. Select the text and copy it.");
  }
}

function Body({ draft }: { draft: DraftState }) {
  if (draft.loading) return <LoadingState compact label="Writing a draft" />;
  if (draft.error) {
    return (
      <div className="flex flex-col gap-3">
        <p role="alert" className="rounded-md bg-destructive-subtle p-3 text-sm font-medium text-destructive-subtle-foreground">{draft.error}</p>
        <ModelRetiredNotice task="write the message" onSwitched={draft.retry} />
      </div>
    );
  }
  return <Textarea aria-label="Message" rows={8} value={draft.text} onChange={(e) => draft.setText(e.target.value)} />;
}

export default function DraftModal({ draft, onMessaged }: { draft: DraftState; onMessaged: (contactId: string) => void }) {
  const { target, loading, text } = draft;
  const id = target?.contactId;
  const footer = (
    <>
      <Button variant="ghost" onClick={draft.retry} disabled={loading}>Try again</Button>
      {id && <Button variant="outline" onClick={() => { onMessaged(id); draft.close(); }} disabled={loading}>Mark as messaged</Button>}
      <Button onClick={() => copy(text)} disabled={loading || !text}>Copy</Button>
    </>
  );
  return (
    <Modal open={!!target} onOpenChange={(open) => { if (!open) draft.close(); }}>
      <ModalContent title={`Message to ${target?.name ?? ""}`} description="Edit it, then send it yourself." footer={footer}>
        <Body draft={draft} />
      </ModalContent>
    </Modal>
  );
}
