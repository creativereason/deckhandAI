"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal, ModalContent } from "@/components/ui/modal";
import AnswerPasteBox from "@/components/import/AnswerPasteBox";
import ImportReviewDialog from "@/components/import/ImportReviewDialog";
import { useAnswers } from "@/components/import/use-answers";
import type { Answer } from "@/lib/import-answer";
import type { ImportChanges } from "@/lib/import-apply";
import type { Existing } from "@/lib/import-merge";

interface Props {
  current?: Existing;
  onClose: () => void;
  onSaved: (changes: ImportChanges) => void;
}

/** Paste, then check. Used from Settings; the setup wizard has its own paste step. */
export default function ImportDialog({ current, onClose, onSaved }: Props) {
  const answers = useAnswers();
  const [reading, setReading] = useState<Answer[] | null>(null);

  if (reading) {
    return <ImportReviewDialog answers={reading} current={current} onBack={() => setReading(null)} onDone={onClose} onSaved={onSaved} />;
  }
  return (
    <Modal open onOpenChange={(open) => { if (!open) onClose(); }}>
      <ModalContent
        title="Bring in what another AI tool knows"
        description="Nothing is saved until you check it."
        footer={
          <>
            <Button variant="ghost" className="mr-auto" onClick={onClose}>Cancel</Button>
            <Button disabled={!answers.filled} onClick={() => setReading(answers.read())}>{answers.readLabel}</Button>
          </>
        }
      >
        <AnswerPasteBox answers={answers} />
      </ModalContent>
    </Modal>
  );
}
