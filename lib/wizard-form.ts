// The setup wizard's form: built from a saved config, filled from a resume, and turned back into a config.
// Client-safe: no server imports.
import type { AppConfig } from "@/lib/config";
import { presetAi, type ProviderId } from "@/lib/ai-providers";
import { splitName, type ResumeImport } from "@/lib/resume-import";
import { applyToConfig, type ImportChanges } from "@/lib/import-apply";

export interface WizardForm {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  website: string;
  linkedin: string;
  hubCity: string;
  hubState: string;
  hubZip: string;
  hubRadius: string;
  openToRemote: boolean;
  openToHybrid: boolean;
  titlesRaw: string;
  minFte: string;
  minHourly: string;
  openToContract: boolean;
  provider: ProviderId;
}

export const EMPTY_FORM: WizardForm = {
  firstName: "", lastName: "", email: "", phone: "", website: "", linkedin: "",
  hubCity: "", hubState: "", hubZip: "", hubRadius: "25", openToRemote: true, openToHybrid: true,
  titlesRaw: "", minFte: "", minHourly: "", openToContract: true,
  provider: "anthropic",
};

const DEFAULT_SCHEDULE = "0 8 * * 1-5";
const numberText = (n: number | undefined) => (n ? String(n) : "");

/** Starts the wizard from what is already saved, so running setup again shows the current settings. */
export function formFromConfig(config: AppConfig): WizardForm {
  const c = config.candidate ?? {};
  const p = config.preferences ?? {};
  const loc = p.locations ?? {};
  const { first, last } = splitName(c.name ?? "");
  return {
    firstName: first, lastName: last, email: c.email ?? "", phone: c.phone ?? "", website: c.website ?? "", linkedin: c.linkedin ?? "",
    hubCity: loc.hub_city ?? "", hubState: loc.hub_state ?? "", hubZip: loc.hub_zip ?? "",
    hubRadius: String(loc.hub_radius_miles ?? 25), openToRemote: loc.remote ?? true, openToHybrid: loc.hybrid ?? true,
    titlesRaw: (p.titles ?? []).join("\n"), minFte: numberText(p.salary?.min_fte), minHourly: numberText(p.salary?.min_contract_hourly),
    openToContract: p.open_to_contract ?? true,
    provider: config.ai?.provider ?? EMPTY_FORM.provider,
  };
}

/** Fills only the empty fields, so nothing the person typed or saved is replaced. */
export function fillFormFromResume(form: WizardForm, result: ResumeImport): WizardForm {
  const name = splitName(result.candidate.name);
  const found: Partial<WizardForm> = {
    firstName: name.first, lastName: name.last,
    email: result.candidate.email, phone: result.candidate.phone, website: result.candidate.website, linkedin: result.candidate.linkedin,
    hubCity: result.location?.city, hubState: result.location?.state, titlesRaw: result.titles.join("\n"),
  };
  const next = { ...form };
  for (const [key, value] of Object.entries(found) as [keyof WizardForm, string | undefined][]) {
    if (value && !String(form[key]).trim()) Object.assign(next, { [key]: value });
  }
  return next;
}

/** The config to save. Settings the wizard doesn't show (schedule, export style, the passed toggle, the model) carry over. */
export function configFromForm(form: WizardForm, saved: AppConfig): AppConfig {
  const name = `${form.firstName.trim()} ${form.lastName.trim()}`.trim();
  const preferences = {
    ...saved.preferences,
    titles: form.titlesRaw.split("\n").map((t) => t.trim()).filter(Boolean),
    salary: { min_fte: parseInt(form.minFte) || 0, min_contract_hourly: parseInt(form.minHourly) || 0 },
    open_to_contract: form.openToContract,
    locations: {
      // A metro area belongs to the hub city it was entered for.
      ...(form.hubCity === (saved.preferences?.locations?.hub_city ?? "") && saved.preferences?.locations?.hub_metro && { hub_metro: saved.preferences.locations.hub_metro }),
      remote: form.openToRemote, hybrid: form.openToHybrid,
      hub_city: form.hubCity, hub_state: form.hubState, hub_zip: form.hubZip, hub_radius_miles: parseInt(form.hubRadius) || 25,
    },
  };
  const ai = saved.ai?.provider === form.provider ? saved.ai : presetAi(form.provider);
  return {
    ...saved,
    candidate: { name, email: form.email, phone: form.phone, website: form.website, linkedin: form.linkedin },
    preferences,
    scraping: saved.scraping ?? { schedule: DEFAULT_SCHEDULE },
    ai,
  };
}

/** The saved config with what has been typed into the wizard laid over it, for comparing an import against. */
export function enteredConfig(form: WizardForm, saved: AppConfig): AppConfig {
  const titles = form.titlesRaw.split("\n").map((t) => t.trim()).filter(Boolean);
  return {
    ...saved,
    preferences: {
      ...saved.preferences,
      titles,
      salary: { min_fte: parseInt(form.minFte) || 0, min_contract_hourly: parseInt(form.minHourly) || 0 },
      // The remote and hybrid boxes start ticked, so only a saved choice counts as the person's.
      locations: { ...saved.preferences?.locations, ...(form.hubCity && { hub_city: form.hubCity, hub_state: form.hubState }) },
    },
  };
}

/** Puts what an import added into the form, so finishing setup doesn't write over it. */
export function applyImportToForm(form: WizardForm, changes: ImportChanges): WizardForm {
  const next = applyToConfig(enteredConfig(form, {}), changes).preferences ?? {};
  return {
    ...form,
    titlesRaw: changes.titles.length ? (next.titles ?? []).join("\n") : form.titlesRaw,
    ...(changes.minSalary && { minFte: String(changes.minSalary) }),
    ...(changes.minHourly && { minHourly: String(changes.minHourly) }),
    ...(changes.location && { hubCity: changes.location.city, hubState: changes.location.state }),
    ...(changes.work && { openToRemote: changes.work.remote, openToHybrid: changes.work.hybrid }),
  };
}
