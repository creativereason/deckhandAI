"use client";
import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Notice } from "@/components/settings/SettingsSection";
import { describeImport, type ResumeImport } from "@/lib/resume-import";
import { importResume } from "@/lib/resume-import-client";

interface Props {
  aiReady: boolean;
  result: ResumeImport | null;
  onImported: (result: ResumeImport) => void;
}

/** The wizard's resume step: upload a file or paste the text, and the AI fills in the profile. */
export default function ResumeImportStep({ aiReady, result, onImported }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [reading, setReading] = useState(false);

  if (!aiReady) {
    return (
      <Notice title="Reading a resume needs an AI key">
        <p>Go back a step to add one, or skip this for now. You can fill in your work history later under Settings → AI Profile.</p>
      </Notice>
    );
  }

  async function read() {
    setReading(true);
    setError(undefined);
    const outcome = await importResume({ file, text });
    setReading(false);
    if (outcome.ok) onImported(outcome.result);
    else setError(outcome.error);
  }

  return (
    <div className="flex flex-col gap-4">
      {result && (
        <p role="status" className="flex items-center gap-2 text-sm">
          <CheckCircle2 className="size-4 text-success" aria-hidden />
          {describeImport(result)} Your contact details and target titles are filled in on the next steps.
        </p>
      )}
      <Field label="Resume file" hint="PDF, Word (.docx) or text, up to 4 MB.">
        {(p) => <Input {...p} type="file" accept=".pdf,.docx,.txt,.md,application/pdf,text/plain" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />}
      </Field>
      <Field label="Or paste the text" error={error}>
        {(p) => <Textarea {...p} rows={5} value={text} disabled={!!file} onChange={(e) => setText(e.target.value)} />}
      </Field>
      <div>
        <Button onClick={read} loading={reading} disabled={!file && !text.trim()} variant={result ? "outline" : "default"}>
          {result ? "Read it again" : "Read my resume"}
        </Button>
      </div>
      {reading && <p className="text-xs text-muted-foreground">This can take up to a minute for a long resume.</p>}
    </div>
  );
}
