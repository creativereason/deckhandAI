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
import type { AppConfig } from "@/lib/config";
import type { Profile } from "@/lib/profile";
import { HOSTED_PROVIDERS, presetAi, type ProviderId } from "@/lib/ai-providers";
import { mergeImportedProfile, splitName, type ResumeImport } from "@/lib/resume-import";

// The AI key comes first because the resume step uses it, and the resume fills in the steps after it.
const STEP = { ai: 1, resume: 2, contact: 3, location: 4, preferences: 5, done: 6 } as const;
const TOTAL_STEPS = 6;
const NO_KEY: AiKeyState = { configured: false, source: null, storable: false };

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

  // Job preferences
  const [titlesRaw, setTitlesRaw] = useState("");
  const [minFte, setMinFte] = useState("");
  const [minHourly, setMinHourly] = useState("");
  const [openToContract, setOpenToContract] = useState(true);

  // AI model. The key is checked and saved on its own; the provider is saved with the rest.
  const [provider, setProvider] = useState<ProviderId>("anthropic");
  const [keyState, setKeyState] = useState<AiKeyState>(NO_KEY);

  // Resume. What it finds fills empty fields on the later steps, and the profile is saved on finish.
  const [imported, setImported] = useState<ResumeImport | null>(null);

  useEffect(() => {
    fetch("/api/ai-key", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : NO_KEY))
      .then((state: AiKeyState) => setKeyState(state))
      .catch(() => setKeyState(NO_KEY));
  }, []);

  function canAdvance() {
    if (step === STEP.contact) return firstName.trim().length > 0;
    return true;
  }

  function fillFromResume(result: ResumeImport) {
    setImported(result);
    const { candidate } = result;
    const name = splitName(candidate.name);
    const fillEmpty = (current: string, value: string, set: (v: string) => void) => { if (!current.trim() && value) set(value); };
    fillEmpty(firstName, name.first, setFirstName);
    fillEmpty(lastName, name.last, setLastName);
    fillEmpty(email, candidate.email, setEmail);
    fillEmpty(phone, candidate.phone, setPhone);
    fillEmpty(website, candidate.website, setWebsite);
    fillEmpty(linkedin, candidate.linkedin, setLinkedin);
    fillEmpty(titlesRaw, result.titles.join("\n"), setTitlesRaw);
  }

  // Fills only the empty parts of any profile already saved, so nothing written by hand is lost.
  async function saveImportedProfile(profile: Profile) {
    const existing = await fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})) as Profile;
    const res = await fetch("/api/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(mergeImportedProfile(existing, profile)),
    });
    if (!res.ok) throw new Error(await res.text());
  }

  async function finish() {
    setSaving(true);
    const config: AppConfig = {
      candidate: {
        name: `${firstName.trim()} ${lastName.trim()}`.trim(),
        email,
        phone,
        website,
        linkedin,
      },
      preferences: {
        titles: titlesRaw.split("\n").map((t) => t.trim()).filter(Boolean),
        salary: {
          min_fte: parseInt(minFte) || 0,
          min_contract_hourly: parseInt(minHourly) || 0,
        },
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

    try {
      const res = await fetch("/api/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      if (!res.ok) throw new Error(await res.text());
      if (imported) await saveImportedProfile(imported.profile);
      onComplete(config);
    } catch (err) {
      toast.error(`Setup failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  const titles = ["Welcome to deckhandAI", "Your resume", "Contact details", "Location", "Job preferences", "You're all set"];
  const descriptions = [
    "Setup takes about 2 minutes. Start by connecting an AI model. Deckhand uses your own key to read your resume, write cover letters and score jobs. You can skip this and add it later.",
    "Deckhand reads it to fill in your profile, contact details and target titles. You can check everything on the next steps.",
    "Used on your cover letters and resumes.",
    "Used to filter hybrid and local roles by commute distance.",
    "Used to filter scraped roles and personalize your tracker.",
    "Your profile is ready. A couple of things to do next:",
  ];
  const skippable = (step === STEP.ai && !keyState.configured) || (step === STEP.resume && !imported);

  return (
    <Modal open onOpenChange={() => { /* setup is required: it cannot be dismissed */ }}>
      <ModalContent
        hideClose
        title={titles[step - 1]}
        description={`Step ${step} of ${TOTAL_STEPS}. ${descriptions[step - 1]}`}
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

          {step === STEP.preferences && (
            <>
              <Field label="Target titles" hint="One per line.">
                {(p) => <Textarea {...p} rows={4} placeholder={"Senior UX Designer\nDirector of Product Design\nHead of Design"} value={titlesRaw} onChange={(e) => setTitlesRaw(e.target.value)} />}
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Min salary, FTE ($/yr)">{(p) => <Input {...p} type="number" placeholder="150000" value={minFte} onChange={(e) => setMinFte(e.target.value)} />}</Field>
                <Field label="Min rate, contract ($/hr)">{(p) => <Input {...p} type="number" placeholder="75" value={minHourly} onChange={(e) => setMinHourly(e.target.value)} />}</Field>
              </div>
              <Checkbox label="Open to staffing / contract roles" checked={openToContract} onCheckedChange={setOpenToContract} />
            </>
          )}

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

          {step === STEP.done && (
            <>
              <ol className="flex list-decimal flex-col gap-3 pl-5 text-sm">
                {!keyState.configured && <li>Add an AI key any time in <strong className="font-semibold">Settings → AI Model</strong>. Cover letters, tailoring and scoring wait for it.</li>}
                <li>Add your work history in <strong className="font-semibold">Settings → AI Profile</strong>. That is what the AI uses to write cover letters and tailoring notes.</li>
                <li>Add companies to watch in <strong className="font-semibold">Settings → Scrape Targets</strong> to find new roles.</li>
              </ol>
              <p className="text-xs text-muted-foreground">You can update your profile and preferences anytime in Settings.</p>
            </>
          )}
        </div>
      </ModalContent>
    </Modal>
  );
}
