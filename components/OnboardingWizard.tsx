"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal, ModalContent } from "@/components/ui/modal";
import { RadioGroup, RadioItem } from "@/components/ui/radio-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import AiKeyForm, { type AiKeyState } from "@/components/settings/AiKeyForm";
import { Notice } from "@/components/settings/SettingsSection";
import ResumeImportStep from "@/components/ResumeImportStep";
import AnswerPasteBox from "@/components/import/AnswerPasteBox";
import ImportReviewDialog from "@/components/import/ImportReviewDialog";
import { useAnswers } from "@/components/import/use-answers";
import SetupChecklist from "@/components/onboarding/SetupChecklist";
import { FirstSearchChoice } from "@/components/onboarding/FirstSearchChoice";
import { useCapabilities } from "@/components/use-capabilities";
import { FIRST_SEARCH_PATH, firstSearchOffer } from "@/lib/first-search";
import { EducationEditor, HeadlineFields, PortfolioFields, StrengthGroupsEditor, WorkHistoryEditor, WritingRulesEditor } from "@/components/profile/ProfileEditors";
import type { AppConfig } from "@/lib/config";
import { CONFIG_LOAD_ERROR, patchConfig } from "@/lib/config-client";
import type { Profile } from "@/lib/profile";
import { HOSTED_PROVIDERS, PROVIDERS, presetAi, type ProviderId } from "@/lib/ai-providers";
import { hasProfileContent, normalizeProfile, withoutEmptyRows } from "@/lib/profile-edit";
import { profileChecklist } from "@/lib/profile-checklist";
import { mergeImportedProfile, type ResumeImport } from "@/lib/resume-import";
import { EMPTY_FORM, applyImportToForm, configFromForm, enteredConfig, fillFormFromResume, formFromConfig, type WizardForm } from "@/lib/wizard-form";
import type { Answer } from "@/lib/import-answer";
import { applyToConfig, applyToProfile, type ImportChanges } from "@/lib/import-apply";

// The AI key comes first because the resume step uses it, and the resume fills in the steps after it.
const STEP = { ai: 1, resume: 2, contact: 3, location: 4, targets: 5, profile: 6, work: 7, done: 8 } as const;
const TOTAL_STEPS = 8;
const NO_KEY: AiKeyState = { configured: false, source: null, storable: false };

const TITLES = ["Welcome to deckhandAI", "Bring in what you already have", "Contact details", "Location", "Target jobs", "Your profile", "Work history", "Check your setup"];
const DESCRIPTIONS = [
  "Setup takes a few minutes. Start by connecting an AI model. Deckhand uses your own key to read your resume, write cover letters and score jobs. You can skip this and add it later.",
  "Use a resume, other AI tools, or both.",
  "Used on your cover letters and resumes.",
  "Fit scores use this to judge remote, hybrid and local roles.",
  "Every job in your Inbox gets a fit score against these titles, your pay floor and your location.",
  "Cover letters and tailoring notes start from this. Check what your resume filled in and add what it missed.",
  "The AI quotes these roles and bullets when it writes for you, so check the dates and add your strongest results.",
  "Here's what the AI will work from. You can change any of it later in Settings.",
];

const providerLabel = (id: ProviderId) => PROVIDERS.find((p) => p.value === id)?.label ?? id;

async function putJson(url: string, body: unknown) {
  const res = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(await res.text());
}

interface Props {
  onComplete: (config: AppConfig) => void;
  /** Given when setup is run again by hand: the wizard can then be closed without saving. */
  onCancel?: () => void;
}

export default function OnboardingWizard({ onComplete, onCancel }: Props) {
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const capabilities = useCapabilities();
  const [runFirstSearch, setRunFirstSearch] = useState(false);

  // Contact, location, target jobs and the AI provider. Running setup again starts from the saved config.
  // Until it has loaded, or when it can't be read, nothing may be saved: a save would overwrite what's stored.
  const [saved, setSaved] = useState<AppConfig>({});
  const [configReady, setConfigReady] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [form, setForm] = useState<WizardForm>(EMPTY_FORM);
  const set = <K extends keyof WizardForm>(key: K, value: WizardForm[K]) => setForm((f) => ({ ...f, [key]: value }));
  const [keyState, setKeyState] = useState<AiKeyState>(NO_KEY);

  // Resume and profile. The profile starts from any saved one, the resume fills its gaps, and the person edits it.
  const [imported, setImported] = useState<ResumeImport | null>(null);
  const [profile, setProfile] = useState<Profile>({});
  const updateProfile = (patch: Partial<Profile>) => setProfile((p) => ({ ...p, ...patch }));

  // The other way to fill these in: answers pasted from another AI tool. No AI key needed.
  const answers = useAnswers();
  const [source, setSource] = useState<"resume" | "tools">("resume");
  const [reading, setReading] = useState<Answer[] | null>(null);
  const [broughtIn, setBroughtIn] = useState(false);

  useEffect(() => {
    fetch("/api/ai-key", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : NO_KEY))
      .then((state: AiKeyState) => setKeyState(state))
      .catch(() => setKeyState(NO_KEY));
    fetch("/api/config", { cache: "no-store" })
      .then((r) => { if (!r.ok) throw new Error(CONFIG_LOAD_ERROR); return r.json(); })
      .then((config: AppConfig) => { setSaved(config); setForm(formFromConfig(config)); setConfigReady(true); })
      .catch(() => setConfigError(CONFIG_LOAD_ERROR));
    fetch("/api/profile", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : {}))
      .then((saved: Profile) => setProfile((current) => normalizeProfile(mergeImportedProfile(current, saved))))
      .catch(() => { /* a new setup has no profile yet */ });
  }, []);

  function canAdvance() {
    if (step === STEP.contact) return form.firstName.trim().length > 0;
    return true;
  }

  function fillFromResume(result: ResumeImport) {
    setImported(result);
    setProfile((current) => normalizeProfile(mergeImportedProfile(current, result.profile)));
    setForm((f) => fillFormFromResume(f, result));
  }

  function fillFromAnswers(changes: ImportChanges) {
    setBroughtIn(true);
    setSaved((config) => applyToConfig(config, changes));
    setForm((f) => applyImportToForm(f, changes));
    setProfile((current) => normalizeProfile(applyToProfile(current, changes)));
  }

  const fullName = `${form.firstName.trim()} ${form.lastName.trim()}`.trim();
  const buildConfig = () => configFromForm(form, saved);

  const searchOffer = firstSearchOffer(buildConfig(), { hasKey: keyState.configured, braveSearch: capabilities?.braveSearch ?? false });

  const finalProfile = () => withoutEmptyRows({ ...profile, name: profile.name?.trim() || fullName });

  async function finish() {
    setSaving(true);
    const config = buildConfig();
    try {
      // Only the parts this wizard sets. The candidate keeps any fields it doesn't show.
      await patchConfig({ candidate: { ...saved.candidate, ...config.candidate }, preferences: config.preferences, scraping: config.scraping, ai: config.ai });
      const toSave = finalProfile();
      if (hasProfileContent(toSave)) await putJson("/api/profile", toSave);
      onComplete(config);
      if (runFirstSearch && searchOffer) router.push(FIRST_SEARCH_PATH);
    } catch (err) {
      toast.error(`Setup failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  const hostedProvider = HOSTED_PROVIDERS.some((p) => p.value === form.provider);
  const onTools = step === STEP.resume && source === "tools" && !broughtIn;
  const skippable = (step === STEP.ai && !keyState.configured) || (step === STEP.resume && !imported && !broughtIn);
  const wide = step === STEP.profile || step === STEP.work;

  if (reading) {
    return (
      <ImportReviewDialog
        answers={reading}
        current={{ config: enteredConfig(form, saved), profile }}
        onBack={() => setReading(null)}
        onDone={() => setReading(null)}
        onSaved={fillFromAnswers}
      />
    );
  }

  return (
    // A first setup is required, so it can't be dismissed. A setup run again by hand can.
    <Modal open onOpenChange={(open) => { if (!open) onCancel?.(); }}>
      <ModalContent
        hideClose={!onCancel}
        size={wide ? "lg" : "md"}
        title={TITLES[step - 1]}
        description={`Step ${step} of ${TOTAL_STEPS}. ${DESCRIPTIONS[step - 1]}`}
        footer={
          <>
            {step > 1 && <Button onClick={() => setStep((s) => s - 1)} variant="ghost" className="mr-auto">Back</Button>}
            {step < TOTAL_STEPS
              ? <Button onClick={() => setStep((s) => s + 1)} disabled={!canAdvance() || configError !== null} variant={onTools || skippable ? "outline" : "default"}>{skippable ? "Skip for now" : "Continue"}</Button>
              : <Button onClick={finish} loading={saving} disabled={!configReady}>Go to tracker</Button>}
            {onTools && <Button disabled={!answers.filled} onClick={() => setReading(answers.read())}>{answers.readLabel}</Button>}
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div role="progressbar" aria-label="Setup progress" aria-valuemin={1} aria-valuemax={TOTAL_STEPS} aria-valuenow={step} className="flex gap-2">
            {Array.from({ length: TOTAL_STEPS }).map((_, i) => <div key={i} className={`h-2 flex-1 rounded-sm ${i < step ? "bg-primary" : "bg-muted"}`} />)}
          </div>

          {configError && <Notice tone="warning" title="Couldn't load your settings">{configError}</Notice>}

          {step === STEP.ai && (
            <>
              {keyState.source !== "env" && !hostedProvider && (
                <p className="text-sm">You use {providerLabel(form.provider)}, set in AI &amp; bots &gt; Setup.</p>
              )}
              {keyState.source !== "env" && hostedProvider && (
                <RadioGroup aria-label="AI provider" value={form.provider} onValueChange={(v) => set("provider", v as ProviderId)}>
                  {HOSTED_PROVIDERS.map((p) => <RadioItem key={p.value} value={p.value} label={p.label} />)}
                </RadioGroup>
              )}
              <AiKeyForm ai={buildConfig().ai ?? presetAi(form.provider)} keyState={keyState} onChange={setKeyState} />
              <p className="text-xs text-muted-foreground">Ollama and custom endpoints are in AI &amp; bots &gt; Setup.</p>
            </>
          )}

          {step === STEP.resume && (
            <Tabs value={source} onValueChange={(v) => setSource(v as "resume" | "tools")}>
              <TabsList aria-label="Where to bring it in from">
                <TabsTrigger value="resume">Resume</TabsTrigger>
                <TabsTrigger value="tools">Other AI tools</TabsTrigger>
              </TabsList>
              {/* Kept mounted so a chosen file or pasted resume survives a look at the other tab. */}
              <TabsContent value="resume" keepMounted className="data-hidden:hidden">
                <ResumeImportStep aiReady={keyState.configured} result={imported} onImported={fillFromResume} />
              </TabsContent>
              <TabsContent value="tools">
                {broughtIn && <p role="status" className="mb-4 text-sm">Saved what you picked from your other tools.</p>}
                <AnswerPasteBox answers={answers} />
              </TabsContent>
            </Tabs>
          )}

          {step === STEP.contact && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="First name" required>{(p) => <Input {...p} value={form.firstName} onChange={(e) => set("firstName", e.target.value)} />}</Field>
                <Field label="Last name">{(p) => <Input {...p} value={form.lastName} onChange={(e) => set("lastName", e.target.value)} />}</Field>
              </div>
              <Field label="Email">{(p) => <Input {...p} type="email" value={form.email} onChange={(e) => set("email", e.target.value)} />}</Field>
              <Field label="Phone">{(p) => <Input {...p} value={form.phone} onChange={(e) => set("phone", e.target.value)} />}</Field>
              <Field label="Website">{(p) => <Input {...p} placeholder="https://yoursite.com" value={form.website} onChange={(e) => set("website", e.target.value)} />}</Field>
              <Field label="LinkedIn">{(p) => <Input {...p} placeholder="https://linkedin.com/in/yourhandle" value={form.linkedin} onChange={(e) => set("linkedin", e.target.value)} />}</Field>
            </>
          )}

          {step === STEP.location && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="City">{(p) => <Input {...p} placeholder="Austin" value={form.hubCity} onChange={(e) => set("hubCity", e.target.value)} />}</Field>
                <Field label="State">{(p) => <Input {...p} placeholder="TX" maxLength={2} value={form.hubState} onChange={(e) => set("hubState", e.target.value)} />}</Field>
                <Field label="ZIP">{(p) => <Input {...p} placeholder="63101" value={form.hubZip} onChange={(e) => set("hubZip", e.target.value)} />}</Field>
              </div>
              <Field label="Hybrid commute radius (miles)">{(p) => <Input {...p} type="number" value={form.hubRadius} onChange={(e) => set("hubRadius", e.target.value)} />}</Field>
              <div className="flex flex-col gap-2">
                <Checkbox label="Open to remote roles" checked={form.openToRemote} onCheckedChange={(v) => set("openToRemote", v)} />
                <Checkbox label="Open to hybrid roles" checked={form.openToHybrid} onCheckedChange={(v) => set("openToHybrid", v)} />
              </div>
            </>
          )}

          {step === STEP.targets && (
            <>
              <Field label="Target titles" hint="One per line. Include the variations companies use, like Head of Design and Design Director.">
                {(p) => <Textarea {...p} rows={4} placeholder={"Senior UX Designer\nDirector of Product Design\nHead of Design"} value={form.titlesRaw} onChange={(e) => set("titlesRaw", e.target.value)} />}
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Min salary, FTE ($/yr)">{(p) => <Input {...p} type="number" placeholder="150000" value={form.minFte} onChange={(e) => set("minFte", e.target.value)} />}</Field>
                <Field label="Min rate, contract ($/hr)">{(p) => <Input {...p} type="number" placeholder="75" value={form.minHourly} onChange={(e) => set("minHourly", e.target.value)} />}</Field>
              </div>
              <Checkbox label="Open to staffing / contract roles" checked={form.openToContract} onCheckedChange={(v) => set("openToContract", v)} />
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
              {!keyState.configured && <p className="text-sm">Add an AI key any time in <strong className="font-semibold">AI &amp; bots &gt; Setup</strong>. Cover letters, tailoring and scoring wait for it.</p>}
              {searchOffer
                ? <FirstSearchChoice offer={searchOffer} checked={runFirstSearch} onChange={setRunFirstSearch} />
                : <p className="text-sm">Next, Deckhand can look for openings that match your target titles. After you finish, open <strong className="font-semibold">Find jobs</strong> in your Inbox to run a search or connect your own bot.</p>}
              <p className="text-xs text-muted-foreground">Use Back to fill a gap now, or change anything later in Settings.</p>
            </>
          )}
        </div>
      </ModalContent>
    </Modal>
  );
}
