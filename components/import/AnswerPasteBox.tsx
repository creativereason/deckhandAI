"use client";
import { useState } from "react";
import { Check, Copy, Plus, Trash2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Answers, PastedAnswer } from "@/components/import/use-answers";
import { IMPORT_PROMPT, MAX_ANSWER_CHARS } from "@/lib/import-answer";

function PromptBox() {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const copy = () => navigator.clipboard?.writeText(IMPORT_PROMPT).then(() => setCopied("yes"), () => setCopied("no")) ?? setCopied("no");
  return (
    <div className="flex flex-col gap-3 rounded-md bg-muted p-3">
      <p tabIndex={0} aria-label="Prompt to copy" className="max-h-24 overflow-y-auto text-sm whitespace-pre-wrap">{IMPORT_PROMPT}</p>
      <div className="flex items-center gap-3">
        <Button variant="outline" size="sm" onClick={copy}><Copy aria-hidden />Copy prompt</Button>
        <p role="status" className="text-xs text-muted-foreground">
          {copied === "yes" && "Copied."}
          {copied === "no" && "Couldn't copy. Select the text and copy it yourself."}
        </p>
      </div>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="flex gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-subtle text-xs font-semibold text-primary-subtle-foreground" aria-hidden>{n}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-2"><h3 className="text-sm font-medium">{title}</h3>{children}</div>
    </section>
  );
}

const ErrorText = ({ children }: { children?: string }) =>
  children ? <p role="alert" className="text-xs font-medium text-destructive">{children}</p> : null;

/** A finished answer, folded into one row. */
function FoldedAnswer({ answer, onRemove }: { answer: PastedAnswer; onRemove: () => void }) {
  const Icon = answer.error ? TriangleAlert : Check;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-3 rounded-md border border-border py-1 pr-1 pl-3 text-sm">
        <Icon className={answer.error ? "size-4 shrink-0 text-destructive" : "size-4 shrink-0 text-success"} aria-hidden />
        <span className="shrink-0 font-medium">{answer.source}</span>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">{answer.text.slice(0, 120)}</span>
        <Button variant="ghost" size="sm" aria-label={`Remove ${answer.source} answer`} onClick={onRemove}><Trash2 aria-hidden />Remove</Button>
      </div>
      <ErrorText>{answer.error}</ErrorText>
    </div>
  );
}

function OpenAnswer({ answer, number, onChange }: { answer: PastedAnswer; number: number; onChange: (patch: Partial<PastedAnswer>) => void }) {
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">Answer {number}, from</span>
        <Input aria-label="Which tool is this answer from?" className="w-48" maxLength={40} value={answer.source} onChange={(e) => onChange({ source: e.target.value })} />
      </div>
      <Textarea aria-label={`Answer from ${answer.source}`} aria-invalid={answer.error ? true : undefined} rows={5} maxLength={MAX_ANSWER_CHARS + 1} value={answer.text} onChange={(e) => onChange({ text: e.target.value })} />
      <ErrorText>{answer.error}</ErrorText>
    </>
  );
}

/** Copy the prompt, then paste what each tool says. Reading is the caller's button. */
export default function AnswerPasteBox({ answers: state }: { answers: Answers }) {
  const open = state.answers[state.answers.length - 1];
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">ChatGPT, Claude and Gemini may already know your pay floor, target titles and past applications.</p>
      <Step n={1} title="Copy this into each tool you use"><PromptBox /></Step>
      <Step n={2} title="Paste each answer here">
        {state.answers.slice(0, -1).map((a) => <FoldedAnswer key={a.id} answer={a} onRemove={() => state.remove(a.id)} />)}
        <OpenAnswer key={open.id} answer={open} number={state.answers.length} onChange={(patch) => state.change(open.id, patch)} />
        <div><Button variant="outline" size="sm" onClick={state.add} disabled={!open.text.trim() || !state.canAdd}><Plus aria-hidden />Add another answer</Button></div>
        <p className="text-xs text-muted-foreground">Deckhand combines repeats, and you check everything before it&apos;s saved.</p>
      </Step>
    </div>
  );
}
