"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioItem } from "@/components/ui/radio-group";
import { Code, Notice, SaveBar, SettingsLoading, SettingsSection, SettingsStack } from "@/components/settings/SettingsSection";
import { ScrapeTargets } from "@/components/settings/ScrapeTargets";
import { useCapabilities } from "@/components/use-capabilities";
import type { AppConfig } from "@/lib/config";
import { CONFIG_LOAD_ERROR, patchConfig } from "@/lib/config-client";

const SCHEDULE_PRESETS = [
  { label: "Weekdays at 8am", value: "0 8 * * 1-5" },
  { label: "Daily at 9am", value: "0 9 * * *" },
  { label: "Twice daily (9am + 5pm)", value: "0 9,17 * * 1-5" },
  { label: "Custom", value: "custom" },
];

export default function ScrapingSettings() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState<AppConfig>({});
  const capabilities = useCapabilities();

  const schedule = config.scraping?.schedule ?? "0 8 * * 1-5";
  const presetMatch = SCHEDULE_PRESETS.find((p) => p.value === schedule && p.value !== "custom");
  const [scheduleMode, setScheduleMode] = useState<string>(presetMatch ? schedule : "custom");

  useEffect(() => {
    fetch("/api/config")
      .then((r) => { if (!r.ok) throw new Error(CONFIG_LOAD_ERROR); return r.json(); })
      .then((data: AppConfig) => {
        setConfig(data);
        const s = data.scraping?.schedule ?? "0 8 * * 1-5";
        const match = SCHEDULE_PRESETS.find((p) => p.value === s && p.value !== "custom");
        setScheduleMode(match ? s : "custom");
        setLoading(false);
      })
      .catch(() => { toast.error("Failed to load config"); setLoadError(CONFIG_LOAD_ERROR); setLoading(false); });
  }, []);

  function updateSchedule(value: string) {
    setConfig((prev) => ({
      ...prev,
      scraping: { ...prev.scraping, schedule: value },
    }));
  }

  function handlePresetChange(preset: string) {
    setScheduleMode(preset);
    if (preset !== "custom") updateSchedule(preset);
  }

  async function save() {
    setSaving(true);
    try {
      await patchConfig({ scraping: config.scraping });
      toast.success("Scrape schedule saved");
    } catch (err) {
      toast.error(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <SettingsLoading />;
  if (loadError) return <SettingsStack><Notice tone="warning" title="Couldn't load your settings">{loadError}</Notice></SettingsStack>;

  return (
    <SettingsStack>
      {capabilities && !capabilities.scraping.canScrape && (
        <Notice tone="warning" title="Scraping is off on this install">{capabilities.scraping.message}</Notice>
      )}
      <SettingsSection title="Scrape schedule" description="Used by the GitHub Actions workflow to run automated scrapes. Cron syntax, UTC.">
        <RadioGroup aria-label="Scrape schedule" value={scheduleMode} onValueChange={(v) => handlePresetChange(String(v))}>
          {SCHEDULE_PRESETS.map((preset) => (
            <RadioItem key={preset.value} value={preset.value} label={preset.label} description={preset.value !== "custom" ? preset.value : undefined} />
          ))}
        </RadioGroup>
        {scheduleMode === "custom" && (
          <Field label="Cron expression" hint="Five fields: minute, hour, day of month, month, weekday.">
            {(f) => <Input {...f} className="font-mono" placeholder="0 8 * * 1-5" value={schedule} onChange={(e) => updateSchedule(e.target.value)} />}
          </Field>
        )}
        <p className="text-xs text-muted-foreground">Example: <Code>0 8 * * 1-5</Code> runs weekdays at 8:00 UTC.</p>
      </SettingsSection>

      <SaveBar onSave={save} saving={saving}>Save schedule</SaveBar>

      <ScrapeTargets />
    </SettingsStack>
  );
}
