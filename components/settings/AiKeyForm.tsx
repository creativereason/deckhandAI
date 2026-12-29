"use client";
import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Code, Notice } from "@/components/settings/SettingsSection";
import type { AiConfig } from "@/lib/config";
import { KEY_GUIDE_URL, KEY_PAGES, type ProviderId } from "@/lib/ai-providers";
import { removeAiKey, submitAiKey } from "@/lib/ai-key-client";

export interface AiKeyState { configured: boolean; source: "env" | "stored" | null; storable: boolean }

interface Props {
  ai: AiConfig;
  keyState: AiKeyState;
  onChange: (next: AiKeyState) => void;
}

function KeyPageLink({ provider }: { provider: ProviderId }) {
  const page = KEY_PAGES[provider];
  if (!page) return null;
  return (
    <p className="text-xs text-muted-foreground">
      {page.url ? <>Get a key at <a href={page.url} target="_blank" rel="noreferrer" className="underline">{page.label}<span className="sr-only"> (opens in a new tab)</span></a>.</> : null}
      {page.note && <> {page.note}</>}
      {page.url && <> <a href={KEY_GUIDE_URL} target="_blank" rel="noreferrer" className="underline">Step-by-step instructions<span className="sr-only"> (opens in a new tab)</span></a></>}
    </p>
  );
}

function EnvOnlyNotice() {
  return (
    <Notice>
      <p>This setup keeps the key in the <Code>AI_API_KEY</Code> environment variable.</p>
      <ul className="flex list-disc flex-col gap-1 pl-4">
        <li><strong className="font-semibold">Local:</strong> add <Code>AI_API_KEY=your-key</Code> to <Code>.env.local</Code>, then restart the dev server</li>
        <li><strong className="font-semibold">Vercel:</strong> add <Code>AI_API_KEY</Code> in your project&apos;s Environment Variables settings, then redeploy</li>
      </ul>
    </Notice>
  );
}

function SavedKey({ onReplace, onRemove, removing }: { onReplace: () => void; onRemove: () => void; removing: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="flex items-center gap-2 text-sm"><CheckCircle2 className="size-4 text-success" aria-hidden />A key is saved and working.</p>
      <Button variant="outline" size="sm" onClick={onReplace}>Replace key</Button>
      <Button variant="ghost" size="sm" onClick={onRemove} loading={removing}>Remove key</Button>
    </div>
  );
}

/** Enter, check and save the AI provider key. Shows what to do instead when the key lives in the environment. */
export default function AiKeyForm({ ai, keyState, onChange }: Props) {
  const [apiKey, setApiKey] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const provider: ProviderId = ai.provider ?? "anthropic";

  if (provider === "ollama") return <p className="text-sm">Ollama runs on your own computer and doesn&apos;t need a key.</p>;
  if (keyState.source === "env") {
    return <p className="flex items-center gap-2 text-sm"><CheckCircle2 className="size-4 text-success" aria-hidden />Your key comes from <Code>AI_API_KEY</Code> in the environment.</p>;
  }
  if (!keyState.storable) return <><EnvOnlyNotice /><KeyPageLink provider={provider} /></>;

  async function save() {
    setBusy(true);
    setError(undefined);
    const result = await submitAiKey({ apiKey, provider, model: ai.model || undefined, base_url: ai.base_url || undefined });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setApiKey("");
    setReplacing(false);
    onChange({ ...keyState, configured: true, source: "stored" });
  }

  async function remove() {
    setBusy(true);
    const result = await removeAiKey();
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onChange({ ...keyState, configured: false, source: null });
  }

  if (keyState.configured && !replacing) {
    return <SavedKey onReplace={() => setReplacing(true)} onRemove={remove} removing={busy} />;
  }
  return (
    <div className="flex flex-col gap-3">
      <Field label="API key" error={error} hint="Deckhand sends one short test request, then saves the key encrypted in your database.">
        {(p) => <Input {...p} type="password" autoComplete="off" spellCheck={false} value={apiKey} onChange={(e) => setApiKey(e.target.value)} />}
      </Field>
      <KeyPageLink provider={provider} />
      <div><Button onClick={save} loading={busy} disabled={!apiKey.trim()}>Check and save key</Button></div>
    </div>
  );
}
