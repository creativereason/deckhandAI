"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Notice, SaveBar, SettingsLoading, SettingsSection, SettingsStack } from "@/components/settings/SettingsSection";
import { EducationEditor, HeadlineFields, PortfolioFields, StrengthGroupsEditor, WorkHistoryEditor, WritingRulesEditor } from "@/components/profile/ProfileEditors";
import ImportDialog from "@/components/import/ImportDialog";
import { applyToProfile, type ImportChanges } from "@/lib/import-apply";
import type { Profile } from "@/lib/profile";
import { normalizeProfile } from "@/lib/profile-edit";
import { useSavedProfile } from "@/lib/use-saved-profile";

async function saveProfile(profile: Profile) {
  const res = await fetch("/api/profile", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile),
  });
  if (!res.ok) throw new Error(await res.text());
}

export default function ProfileAiSettings() {
  const { profile, setProfile, loading, refresh, markSaved, isEdited } = useSavedProfile(() => toast.error("Failed to load profile"));
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);

  const update = (patch: Partial<Profile>) => setProfile((p) => ({ ...p, ...patch }));

  async function save() {
    setSaving(true);
    try {
      await saveProfile(profile);
      markSaved(profile);
      toast.success("Profile saved");
    } catch (err) {
      toast.error(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  /** Shows the import at once, then what was really saved. Unsaved edits stay on the page. */
  function showImported(changes: ImportChanges) {
    const next = normalizeProfile(applyToProfile(profile, changes));
    if (!isEdited(profile)) markSaved(next);
    setProfile(next);
    refresh().catch(() => toast.error("Saved, but the page couldn't refresh. Reload it to see the latest."));
  }

  if (loading) return <SettingsLoading />;

  return (
    <SettingsStack>
      <Notice>
        <p>This profile is used by the AI to generate cover letters and tailoring notes. It is never committed to your app repo; it lives in your private data repo.</p>
      </Notice>

      <SettingsSection title="Other AI tools" description="ChatGPT, Claude or Gemini may already know your work history, pay floor and writing style. Copy a prompt, paste the answers back, and check them before anything is saved.">
        <div><Button variant="secondary" onClick={() => setImporting(true)}>Bring in answers</Button></div>
      </SettingsSection>
      {importing && (
        <ImportDialog
          current={{ profile }}
          onClose={() => setImporting(false)}
          onSaved={showImported}
        />
      )}

      <SettingsSection title="Identity">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name">{(f) => <Input {...f} value={profile.name ?? ""} onChange={(e) => update({ name: e.target.value })} />}</Field>
          <div className="flex flex-col gap-4 sm:col-span-2"><HeadlineFields profile={profile} onChange={update} /></div>
          <PortfolioFields profile={profile} onChange={update} />
        </div>
        <StrengthGroupsEditor groups={profile.strengthGroups} onChange={(strengthGroups) => update({ strengthGroups })} />
      </SettingsSection>

      <SettingsSection title="Work history">
        <WorkHistoryEditor roles={profile.experience} onChange={(experience) => update({ experience })} />
      </SettingsSection>

      <SettingsSection title="Education">
        <EducationEditor schools={profile.education} onChange={(education) => update({ education })} />
      </SettingsSection>

      <SettingsSection title="Writing rules" description="Instructions the AI follows when generating documents. Describe tone, style, and anything to avoid.">
        <WritingRulesEditor rules={profile.writing_rules} onChange={(writing_rules) => update({ writing_rules })} />
      </SettingsSection>

      <SaveBar onSave={save} saving={saving}>Save profile</SaveBar>
    </SettingsStack>
  );
}
