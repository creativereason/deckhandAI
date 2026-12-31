"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioItem } from "@/components/ui/radio-group";
import { Code, Notice, SaveBar, SettingsLoading, SettingsSection, SettingsStack } from "@/components/settings/SettingsSection";
import ModelChoices from "@/components/settings/ModelChoices";
import AiKeyForm, { type AiKeyState } from "@/components/settings/AiKeyForm";
import type { AppConfig, AiConfig } from "@/lib/config";
import { CONFIG_LOAD_ERROR, patchConfig } from "@/lib/config-client";
import type { AiSettingsView } from "@/lib/ai-settings";
import { PROVIDERS } from "@/lib/ai-providers";

const ENV_VAR_NAMES = { provider: "AI_PROVIDER", model: "AI_MODEL", base_url: "AI_BASE_URL" } as const;
const NO_LOCKS: AiSettingsView["envLocked"] = { provider: false, model: false, base_url: false };

function EnvLockNotice({ names }: { names: string[] }) {
  return (
    <Notice>
      <p>Set by environment variable ({names.map((n, i) => <span key={n}>{i > 0 && ", "}<Code>{n}</Code></span>)}), so it can&apos;t be changed here. The value shown is what the app is using.</p>
      <p>To manage it here instead, remove {names.length > 1 ? "those lines" : "that line"} from <Code>.env.local</Code> (or from your Vercel project&apos;s Environment Variables), then restart the dev server or redeploy.</p>
    </Notice>
  );
}

const NEEDS_BASE_URL: Array<AiConfig["provider"]> = ["ollama", "gemini", "grok", "custom"];

/** AI provider, model and key. */
export default function ModelSettings({ onSaved }: { onSaved?: () => void }) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState<AppConfig>({});
  const [keyState, setKeyState] = useState<AiKeyState>({ configured: true, source: null, storable: false });
  const [effective, setEffective] = useState<AiConfig>({});
  const [locked, setLocked] = useState(NO_LOCKS);

  // Stored values are what Save writes; env-locked fields display what the server is really using.
  const stored = config.ai ?? {};
  const ai: AiConfig = {
    provider: locked.provider ? effective.provider : stored.provider,
    model: locked.model ? effective.model : stored.model,
    base_url: locked.base_url ? effective.base_url : stored.base_url,
  };
  const lockedNames = (fields: Array<keyof typeof ENV_VAR_NAMES>) =>
    fields.filter((f) => locked[f]).map((f) => ENV_VAR_NAMES[f]);

  useEffect(() => {
    // Development runs this twice; a late first reply must not replace what was typed since.
    let current = true;
    fetch("/api/config")
      .then((r) => { if (!r.ok) throw new Error(CONFIG_LOAD_ERROR); return r.json(); })
      .then((data: AppConfig & { ai_key_configured?: boolean; ai_key_source?: AiKeyState["source"]; ai_key_storable?: boolean; ai_effective?: AiConfig; ai_env_locked?: AiSettingsView["envLocked"] }) => {
        if (!current) return;
        setKeyState({ configured: data.ai_key_configured ?? false, source: data.ai_key_source ?? null, storable: data.ai_key_storable ?? false });
        setEffective(data.ai_effective ?? {});
        setLocked(data.ai_env_locked ?? NO_LOCKS);
        // Read-only fields must not be saved back into config.json.
        const { ai_key_configured: _key, ai_key_source: _source, ai_key_storable: _storable, ai_effective: _eff, ai_env_locked: _lock, ...rest } = data;
        setConfig(rest);
        setLoading(false);
      })
      .catch(() => { if (!current) return; toast.error("Failed to load config"); setLoadError(CONFIG_LOAD_ERROR); setLoading(false); });
    return () => { current = false; };
  }, []);

  function updateAi(updates: Partial<AiConfig>) {
    setConfig((prev) => ({ ...prev, ai: { ...prev.ai, ...updates } }));
  }

  function handleProviderChange(provider: AiConfig["provider"]) {
    const preset = PROVIDERS.find((p) => p.value === provider);
    updateAi({
      provider,
      model: locked.model ? stored.model : preset?.defaultModel || stored.model || "",
      base_url: NEEDS_BASE_URL.includes(provider)
        ? (preset?.baseUrl ?? stored.base_url ?? "")
        : null,
    });
  }

  async function save() {
    setSaving(true);
    try {
      await patchConfig(config.ai ? { ai: config.ai } : {});
      toast.success("Model settings saved");
      onSaved?.();
    } catch (err) {
      toast.error(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <SettingsLoading />;
  if (loadError) return <SettingsStack><Notice tone="warning" title="Couldn't load your settings">{loadError}</Notice></SettingsStack>;

  const showBaseUrl = NEEDS_BASE_URL.includes(ai.provider);

  return (
    <SettingsStack>
      {!keyState.configured && ai.provider !== "ollama" && (
        <Notice tone="warning" title="AI generation isn't set up yet">
          <p>Add an API key below to turn on cover letters, resume tailoring and job scoring.</p>
        </Notice>
      )}

      <SettingsSection title="AI provider" description="Used for cover letter and resume generation. Bring your own model and API key.">
        {locked.provider && <EnvLockNotice names={lockedNames(["provider"])} />}
        <RadioGroup aria-label="AI provider" value={ai.provider ?? ""} onValueChange={(v) => handleProviderChange(v as AiConfig["provider"])} disabled={locked.provider} className="grid gap-2 @xl:grid-cols-2 @4xl:grid-cols-3">
          {PROVIDERS.map((p) => <RadioItem key={p.value} value={p.value} label={p.label} disabled={locked.provider} />)}
        </RadioGroup>
      </SettingsSection>

      <SettingsSection title="Model">
        {(locked.model || locked.base_url) && <EnvLockNotice names={lockedNames(["model", "base_url"])} />}
        <Field label="Model name">
          {(f) => <Input {...f} disabled={locked.model} placeholder={PROVIDERS.find((p) => p.value === ai.provider)?.defaultModel ?? ""} value={ai.model ?? ""} onChange={(e) => updateAi({ model: e.target.value })} />}
        </Field>
        <ModelChoices provider={ai.provider ?? "anthropic"} model={ai.model ?? ""} onPick={(model) => updateAi({ model })} disabled={locked.model} />
        {showBaseUrl && (
          <Field label="Base URL">
            {(f) => <Input {...f} disabled={locked.base_url} placeholder={PROVIDERS.find((p) => p.value === ai.provider)?.baseUrl ?? "https://your-endpoint.example.com/v1"} value={ai.base_url ?? ""} onChange={(e) => updateAi({ base_url: e.target.value })} />}
          </Field>
        )}
      </SettingsSection>

      <SettingsSection title="API key" description="Kept on the server only. It never goes into config or back to the browser.">
        <AiKeyForm ai={ai} keyState={keyState} onChange={setKeyState} />
      </SettingsSection>

      <SaveBar onSave={save} saving={saving}>Save model settings</SaveBar>
    </SettingsStack>
  );
}
