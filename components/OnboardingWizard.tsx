"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal, ModalContent } from "@/components/ui/modal";
import { RadioGroup, RadioItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import AiKeyForm, { type AiKeyState } from "@/components/settings/AiKeyForm";
import ResumeImportStep from "@/components/ResumeImportStep";
import SetupChecklist from "@/components/onboarding/SetupChecklist";
import { EducationEditor, HeadlineFields, PortfolioFields, StrengthGroupsEditor, WorkHistoryEditor, WritingRulesEditor } from "@/components/profile/ProfileEditors";
import type { AppConfig } from "@/lib/config";
import type { Profile } from "@/lib/profile";
import { HOSTED_PROVIDERS, presetAi, type ProviderId } from "@/lib/ai-providers";
import { hasProfileContent, normalizeProfile, withoutEmptyRows } from "@/lib/profile-edit";
import { profileChecklist } from "@/lib/profile-checklist";
import { mergeImportedProfile, splitName, type ResumeImport } from "@/lib/resume-import";

// The AI key comes first because the resume step uses it, and the resume fills in the steps after it.
const STEP = { ai: 1, resume: 2, contact: 3, location: 4, targets: 5, profile: 6, work: 7, done: 8 } as const;
const TOTAL_STEPS = 8;
const NO_KEY: AiKeyState = { configured: false, source: null, storable: false };

const TITLES = ["Welcome to deckhandAI", "Your resume", "Contact details", "Location", "Target jobs", "Your profile", "Work history", "Check your setup"];
const DESCRIPTIONS = [
  "Setup takes a few minutes. Start by connecting an AI model. Deckhand uses your own key to read your resume, write cover letters and score jobs. You can skip this and add it later.",
  "Deckhand reads it to fill in the next steps: your contact details, location, target titles and work history. You check everything before it's saved.",
  "Used on your cover letters and resumes.",
  "Fit scores use this to judge remote, hybrid and local roles.",
  "Every job in your Inbox gets a fit score against these titles, your pay floor and your location.",
  "Cover letters and tailoring notes start from this. Check what your resume filled in and add what it missed.",
  "The AI quotes these roles and bullets when it writes for you, so check the dates and add your strongest results.",
  "Here's what the AI will work from. You can change any of it later in Settings.",
];

async function putJson(url: string, body: unknown) {
  const res = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(await res.text());
}

interface Props {
  onComplete: (config: AppConfig) => void;
}

export default function OnboardingWizard({ onComplete }: Props) {
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);

  // Contact
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [linkedin, setLinkedin] = useState("");

  // Location
  const [hubCity, setHubCity] = useState("");
  const [hubState, setHubState] = useState("");
  const [hubZip, setHubZip] = useState("");
  const [hubRadius, setHubRadius] = useState("25");
  const [openToRemote, setOpenToRemote] = useState(true);
  const [openToHybrid, setOpenToHybrid] = useState(true);

  // Target jobs
  const [titlesRaw, setTitlesRaw] = useState("");
  const [minFte, setMinFte] = useState("");
  const [minHourly, setMinHourly] = useState("");
  const [openToContract, setOpenToContract] = useState(true);

  // AI model. The key is checked and saved on its own; the provider is saved with the rest.
  const [provider, setProvider] = useState<ProviderId>("anthropic");
  const [keyState, setKeyState] = useState<AiKeyState>(NO_KEY);

  // Resume and profile. The profile starts from any saved one, the resume fills its gaps, and the person edits it.
  const [imported, setImported] = useState<ResumeImport | null>(null);
  const [profile, setProfile] = useState<Profile>({});
  const updateProfile = (patch: Partial<Profile>) => setProfile((p) => ({ ...p, ...patch }));

  useEffect(() => {
    fetch("/api/ai-key", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : NO_KEY))
      .then((state: AiKeyState) => setKeyState(state))
      .catch(() => setKeyState(NO_KEY));
    fetch("/api/profile", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : {}))
      .then((saved: Profile) => setProfile((current) => normalizeProfile(mergeImportedProfile(current, saved))))
      .catch(() => { /* a new setup has no profile yet */ });
  }, []);

  function canAdvance() {
    if (step === STEP.contact) return firstName.trim().length > 0;
    return true;
  }

  function fillFromResume(result: ResumeImport) {
    setImported(result);
    setProfile((current) => normalizeProfile(mergeImportedProfile(current, result.profile)));
    const { candidate } = result;
    const name = splitName(candidate.name);
    const fillEmpty = (current: string, value: string | undefined, set: (v: string) => void) => { if (!current.trim() && value) set(value); };
    fillEmpty(firstName, name.first, setFirstName);
    fillEmpty(lastName, name.last, setLastName);
    fillEmpty(email, candidate.email, setEmail);
    fillEmpty(phone, candidate.phone, setPhone);
    fillEmpty(website, candidate.website, setWebsite);
    fillEmpty(linkedin, candidate.linkedin, setLinkedin);
    fillEmpty(hubCity, result.location?.city, setHubCity);
    fillEmpty(hubState, result.location?.state, setHubState);
    fillEmpty(titlesRaw, result.titles.join("\n"), setTitlesRaw);
  }

  const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();

  function buildConfig(): AppConfig {
    return {
      candidate: { name: fullName, email, phone, website, linkedin },
      preferences: {
        titles: titlesRaw.split("\n").map((t) => t.trim()).filter(Boolean),
        salary: { min_fte: parseInt(minFte) || 0, min_contract_hourly: parseInt(minHourly) || 0 },
        open_to_contract: openToContract,
        locations: {
          remote: openToRemote,
          hybrid: openToHybrid,
          hub_city: hubCity,
          hub_state: hubState,
          hub_zip: hubZip,
          hub_radius_miles: parseInt(hubRadius) || 25,
        },
      },
      scraping: { schedule: "0 8 * * 1-5" },
      ai: presetAi(provider),
    };
  }

  const finalProfile = () => withoutEmptyRows({ ...profile, name: profile.name?.trim() || fullName });

  async function finish() {
    setSaving(true);
    const config = buildConfig();
    try {
      await putJson("/api/config", config);
      const toSave = finalProfile();
      if (hasProfileContent(toSave)) await putJson("/api/profile", toSave);
      onComplete(config);
    } catch (err) {
      toast.error(`Setup failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  const skippable = (step === STEP.ai && !keyState.configured) || (step === STEP.resume && !imported);
  const wide = step === STEP.profile || step === STEP.work;

  return (
    <Modal open onOpenChange={() => { /* setup is required: it cannot be dismissed */ }}>
      <ModalContent
        hideClose
        size={wide ? "lg" : "md"}
        title={TITLES[step - 1]}
        description={`Step ${step} of ${TOTAL_STEPS}. ${DESCRIPTIONS[step - 1]}`}
        footer={
          <>
            {step > 1 && <Button onClick={() => setStep((s) => s - 1)} variant="ghost" className="mr-auto">Back</Button>}
            {step < TOTAL_STEPS
              ? <Button onClick={() => setStep((s) => s + 1)} disabled={!canAdvance()}>{skippable ? "Skip for now" : "Continue"}</Button>
              : <Button onClick={finish} loading={saving}>Go to tracker</Button>}
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div role="progressbar" aria-label="Setup progress" aria-valuemin={1} aria-valuemax={TOTAL_STEPS} aria-valuenow={step} className="flex gap-2">
            {Array.from({ length: TOTAL_STEPS }).map((_, i) => <div key={i} className={`h-2 flex-1 rounded-sm ${i < step ? "bg-primary" : "bg-muted"}`} />)}
          </div>

          {step === STEP.ai && (
            <>
              {keyState.source !== "env" && (
                <RadioGroup aria-label="AI provider" value={provider} onValueChange={(v) => setProvider(v as ProviderId)}>
                  {HOSTED_PROVIDERS.map((p) => <RadioItem key={p.value} value={p.value} label={p.label} />)}
                </RadioGroup>
              )}
              <AiKeyForm ai={presetAi(provider)} keyState={keyState} onChange={setKeyState} />
              <p className="text-xs text-muted-foreground">Ollama and custom endpoints are in Settings → AI Model.</p>
            </>
          )}

          {step === STEP.resume && (
            <ResumeImportStep aiReady={keyState.configured} result={imported} onImported={fillFromResume} />
          )}

          {step === STEP.contact && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="First name" required>{(p) => <Input {...p} value={firstName} onChange={(e) => setFirstName(e.target.value)} />}</Field>
                <Field label="Last name">{(p) => <Input {...p} value={lastName} onChange={(e) => setLastName(e.target.value)} />}</Field>
              </div>
              <Field label="Email">{(p) => <Input {...p} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
              <Field label="Phone">{(p) => <Input {...p} value={phone} onChange={(e) => setPhone(e.target.value)} />}</Field>
              <Field label="Website">{(p) => <Input {...p} placeholder="https://yoursite.com" value={website} onChange={(e) => setWebsite(e.target.value)} />}</Field>
              <Field label="LinkedIn">{(p) => <Input {...p} placeholder="https://linkedin.com/in/yourhandle" value={linkedin} onChange={(e) => setLinkedin(e.target.value)} />}</Field>
            </>
          )}

          {step === STEP.location && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="City">{(p) => <Input {...p} placeholder="St. Louis" value={hubCity} onChange={(e) => setHubCity(e.target.value)} />}</Field>
                <Field label="State">{(p) => <Input {...p} placeholder="MO" maxLength={2} value={hubState} onChange={(e) => setHubState(e.target.value)} />}</Field>
                <Field label="ZIP">{(p) => <Input {...p} placeholder="63101" value={hubZip} onChange={(e) => setHubZip(e.target.value)} />}</Field>
              </div>
              <Field label="Hybrid commute radius (miles)">{(p) => <Input {...p} type="number" value={hubRadius} onChange={(e) => setHubRadius(e.target.value)} />}</Field>
              <div className="flex flex-col gap-2">
                <Checkbox label="Open to remote roles" checked={openToRemote} onCheckedChange={setOpenToRemote} />
                <Checkbox label="Open to hybrid roles" checked={openToHybrid} onCheckedChange={setOpenToHybrid} />
              </div>
            </>
          )}

          {step === STEP.targets && (
            <>
              <Field label="Target titles" hint="One per line. Include the variations companies use, like Head of Design and Design Director.">
                {(p) => <Textarea {...p} rows={4} placeholder={"Senior UX Designer\nDirector of Product Design\nHead of Design"} value={titlesRaw} onChange={(e) => setTitlesRaw(e.target.value)} />}
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Min salary, FTE ($/yr)">{(p) => <Input {...p} type="number" placeholder="150000" value={minFte} onChange={(e) => setMinFte(e.target.value)} />}</Field>
                <Field label="Min rate, contract ($/hr)">{(p) => <Input {...p} type="number" placeholder="75" value={minHourly} onChange={(e) => setMinHourly(e.target.value)} />}</Field>
              </div>
              <Checkbox label="Open to staffing / contract roles" checked={openToContract} onCheckedChange={setOpenToContract} />
            </>
          )}

          {step === STEP.profile && (
            <>
              <HeadlineFields profile={profile} onChange={updateProfile} />
              <StrengthGroupsEditor groups={profile.strengthGroups} onChange={(strengthGroups) => updateProfile({ strengthGroups })} />
              <div className="grid gap-4 sm:grid-cols-2"><PortfolioFields profile={profile} onChange={updateProfile} /></div>
              <div className="flex flex-col gap-2">
                <div>
                  <h3 className="text-sm font-medium">Writing rules</h3>
                  <p className="text-xs text-muted-foreground">Optional. Tone, style and anything the AI should avoid when it writes for you.</p>
                </div>
                <WritingRulesEditor rules={profile.writing_rules} onChange={(writing_rules) => updateProfile({ writing_rules })} />
              </div>
            </>
          )}

          {step === STEP.work && (
            <>
              <WorkHistoryEditor roles={profile.experience} onChange={(experience) => updateProfile({ experience })} />
              <h3 className="text-sm font-medium">Education</h3>
              <EducationEditor schools={profile.education} onChange={(education) => updateProfile({ education })} />
            </>
          )}

          {step === STEP.done && (
            <>
              <SetupChecklist items={profileChecklist(buildConfig(), finalProfile())} />
              {!keyState.configured && <p className="text-sm">Add an AI key any time in <strong className="font-semibold">Settings → AI Model</strong>. Cover letters, tailoring and scoring wait for it.</p>}
              <p className="text-xs text-muted-foreground">Use Back to fill a gap now, or change anything later in Settings → AI Profile and Settings.</p>
            </>
          )}
        </div>
      </ModalContent>
    </Modal>
  );
}
