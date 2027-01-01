"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Notice, SaveBar, SettingsLoading, SettingsSection, SettingsStack } from "@/components/settings/SettingsSection";
import OnboardingWizard from "@/components/OnboardingWizard";
import { ListTextarea } from "@/components/profile/ListTextarea";
import type { AppConfig } from "@/lib/config";
import { CONFIG_LOAD_ERROR, patchConfig } from "@/lib/config-client";

export default function ProfileSettings() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState<AppConfig>({});
  // Raw text, not derived from config: parsing drops blank lines, which would erase each Enter as it is typed.
  const [titlesText, setTitlesText] = useState("");

  const c = config.candidate ?? {};
  const p = config.preferences ?? {};
  const loc = p.locations ?? {};
  const sal = p.salary ?? {};

  const [rerunning, setRerunning] = useState(false);

  function applyConfig(data: AppConfig) {
    setConfig(data);
    setTitlesText((data.preferences?.titles ?? []).join("\n"));
  }

  useEffect(() => {
    // Development runs this twice; a late first reply must not replace what was typed since.
    let current = true;
    fetch("/api/config")
      .then((r) => { if (!r.ok) throw new Error(CONFIG_LOAD_ERROR); return r.json(); })
      .then((data: AppConfig) => { if (!current) return; applyConfig(data); setLoading(false); })
      .catch(() => { if (!current) return; toast.error("Failed to load config"); setLoadError(CONFIG_LOAD_ERROR); setLoading(false); });
    return () => { current = false; };
  }, []);

  function updateCandidate(key: string, value: string) {
    setConfig((prev) => ({ ...prev, candidate: { ...prev.candidate, [key]: value } }));
  }

  function updateLocation(key: string, value: string | boolean | number) {
    setConfig((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        locations: { ...prev.preferences?.locations, [key]: value },
      },
    }));
  }

  function updatePreference(key: string, value: boolean | string[]) {
    setConfig((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, [key]: value },
    }));
  }

  function updateSalary(key: string, value: number) {
    setConfig((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        salary: { ...prev.preferences?.salary, [key]: value },
      },
    }));
  }

  function updateTitles(raw: string) {
    setTitlesText(raw);
    const titles = raw.split("\n").map((t) => t.trim()).filter(Boolean);
    setConfig((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, titles },
    }));
  }

  async function save() {
    setSaving(true);
    try {
      await patchConfig({ candidate: config.candidate, preferences: config.preferences });
      toast.success("Profile saved");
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
      {rerunning && (
        <OnboardingWizard
          onCancel={() => setRerunning(false)}
          onComplete={(saved) => { setRerunning(false); applyConfig(saved); toast.success("Setup saved"); }}
        />
      )}
      <SettingsSection title="Setup wizard" description="Walk through setup again: AI key, resume, contact details, target jobs and your profile. It starts from what's saved now, and nothing changes until you finish, apart from anything you save from another AI tool.">
        <div><Button variant="secondary" onClick={() => setRerunning(true)}>Run setup again</Button></div>
      </SettingsSection>

      <SettingsSection title="Contact" description="Used on cover letters and resumes.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" className="sm:col-span-2">{(f) => <Input {...f} value={c.name ?? ""} onChange={(e) => updateCandidate("name", e.target.value)} />}</Field>
          <Field label="Email">{(f) => <Input {...f} type="email" value={c.email ?? ""} onChange={(e) => updateCandidate("email", e.target.value)} />}</Field>
          <Field label="Phone">{(f) => <Input {...f} value={c.phone ?? ""} onChange={(e) => updateCandidate("phone", e.target.value)} />}</Field>
          <Field label="Website">{(f) => <Input {...f} value={c.website ?? ""} onChange={(e) => updateCandidate("website", e.target.value)} />}</Field>
          <Field label="LinkedIn">{(f) => <Input {...f} value={c.linkedin ?? ""} onChange={(e) => updateCandidate("linkedin", e.target.value)} />}</Field>
        </div>
      </SettingsSection>

      <SettingsSection title="Job preferences" description="Filters scraped roles and tunes AI fit scoring.">
        <Field label="Target titles" hint="One per line.">
          {(f) => <Textarea {...f} rows={4} value={titlesText} onChange={(e) => updateTitles(e.target.value)} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Min salary, FTE ($/yr)">{(f) => <Input {...f} type="number" value={sal.min_fte ?? ""} onChange={(e) => updateSalary("min_fte", Number(e.target.value))} />}</Field>
          <Field label="Min rate, contract ($/hr)">{(f) => <Input {...f} type="number" value={sal.min_contract_hourly ?? ""} onChange={(e) => updateSalary("min_contract_hourly", Number(e.target.value))} />}</Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Deal-breakers" hint="One per line. Fit scores take these into account.">
            {(f) => <ListTextarea {...f} separator="lines" rows={3} value={p.deal_breakers ?? []} onChange={(v) => updatePreference("deal_breakers", v)} />}
          </Field>
          <Field label="Companies to avoid" hint="One per line.">
            {(f) => <ListTextarea {...f} separator="lines" rows={3} value={p.avoid_companies ?? []} onChange={(v) => updatePreference("avoid_companies", v)} />}
          </Field>
        </div>
        <div className="flex flex-col gap-3">
          <Checkbox label="Open to remote roles" checked={loc.remote ?? true} onCheckedChange={(v) => updateLocation("remote", v)} />
          <Checkbox label="Open to hybrid roles (shows the Local / Hybrid section in the tracker)" checked={loc.hybrid ?? true} onCheckedChange={(v) => updateLocation("hybrid", v)} />
          <Checkbox label="Open to staffing / contract roles (shows the Staffing section in the tracker)" checked={p.open_to_contract ?? true} onCheckedChange={(v) => updatePreference("open_to_contract", v)} />
          <Checkbox label="Hide the Passed / Skipped section (it still prevents duplicate imports)" checked={p.hide_passed ?? false} onCheckedChange={(v) => updatePreference("hide_passed", v)} />
        </div>
      </SettingsSection>

      <SettingsSection title="Local hub" description="Where you'd commute for hybrid work. Find jobs searches near it, and fit scores use it to judge hybrid and local roles.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Hub city">{(f) => <Input {...f} placeholder="e.g. Austin" value={loc.hub_city ?? ""} onChange={(e) => updateLocation("hub_city", e.target.value)} />}</Field>
          <Field label="State">{(f) => <Input {...f} placeholder="TX" maxLength={2} value={loc.hub_state ?? ""} onChange={(e) => updateLocation("hub_state", e.target.value.toUpperCase())} />}</Field>
          <Field label="ZIP">{(f) => <Input {...f} placeholder="00000" maxLength={10} value={loc.hub_zip ?? ""} onChange={(e) => updateLocation("hub_zip", e.target.value)} />}</Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Hybrid radius (miles)">
            {(f) => <Input {...f} type="number" value={loc.hub_radius_miles ?? 25} onChange={(e) => updateLocation("hub_radius_miles", Number(e.target.value))} />}
          </Field>
          <Field label="Nearby metro area" optional hint="For when your hub is a suburb. Find people looks near here, because LinkedIn profiles usually name the bigger city.">
            {(f) => <Input {...f} placeholder="e.g. Austin, TX" maxLength={100} value={loc.hub_metro ?? ""} onChange={(e) => updateLocation("hub_metro", e.target.value)} />}
          </Field>
        </div>
      </SettingsSection>

      <SaveBar onSave={save} saving={saving}>Save profile</SaveBar>
    </SettingsStack>
  );
}
