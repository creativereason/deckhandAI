import { describe, expect, it } from "vitest";
import { EMPTY_FORM, configFromForm, fillFormFromResume, formFromConfig, type WizardForm } from "@/lib/wizard-form";
import type { AppConfig } from "@/lib/config";
import type { ResumeImport } from "@/lib/resume-import";

const saved: AppConfig = {
  candidate: { name: "Ada King Lovelace", email: "ada@example.com", phone: "555", website: "https://ada.dev", linkedin: "in/ada" },
  preferences: {
    titles: ["Head of Design", "Design Director"],
    salary: { min_fte: 180000, min_contract_hourly: 90 },
    open_to_contract: false,
    hide_passed: true,
    locations: { remote: true, hybrid: false, hub_city: "St. Louis", hub_state: "MO", hub_zip: "63101", hub_radius_miles: 40 },
  },
  scraping: { schedule: "0 9 * * 1" },
  ai: { provider: "openai", model: "gpt-4.1", base_url: null },
  export: { font: "Georgia" },
};

const resume = (patch: Partial<ResumeImport> = {}): ResumeImport => ({
  candidate: { name: "Grace Hopper", email: "grace@example.com", phone: "", website: "", linkedin: "" },
  location: { city: "Arlington", state: "VA" },
  titles: ["Rear Admiral"],
  profile: {},
  ...patch,
});

describe("formFromConfig", () => {
  // Z — Zero: a new setup starts from the empty form
  it("returns the empty form for an empty config", () => {
    expect(formFromConfig({})).toEqual(EMPTY_FORM);
  });

  // O — One: every saved setting lands in its field
  it("fills each field from a saved config", () => {
    expect(formFromConfig(saved)).toEqual<WizardForm>({
      firstName: "Ada", lastName: "King Lovelace", email: "ada@example.com", phone: "555", website: "https://ada.dev", linkedin: "in/ada",
      hubCity: "St. Louis", hubState: "MO", hubZip: "63101", hubRadius: "40", openToRemote: true, openToHybrid: false,
      titlesRaw: "Head of Design\nDesign Director", minFte: "180000", minHourly: "90", openToContract: false,
      provider: "openai",
    });
  });

  // B — Boundary: a zero pay floor shows as an empty box, not 0
  it("leaves a zero pay floor empty", () => {
    const form = formFromConfig({ preferences: { salary: { min_fte: 0, min_contract_hourly: 0 } } });
    expect([form.minFte, form.minHourly]).toEqual(["", ""]);
  });
});

describe("configFromForm", () => {
  // Z — Zero: the empty form makes the defaults a first setup has always saved
  it("builds a first-run config from the empty form", () => {
    expect(configFromForm({ ...EMPTY_FORM, firstName: "Ada" }, {})).toEqual({
      candidate: { name: "Ada", email: "", phone: "", website: "", linkedin: "" },
      preferences: {
        titles: [],
        salary: { min_fte: 0, min_contract_hourly: 0 },
        open_to_contract: true,
        locations: { remote: true, hybrid: true, hub_city: "", hub_state: "", hub_zip: "", hub_radius_miles: 25 },
      },
      scraping: { schedule: "0 8 * * 1-5" },
      ai: { provider: "anthropic", model: "claude-sonnet-4-6", base_url: null },
    });
  });

  // I — Interface: running setup again keeps the settings the wizard doesn't show
  it("keeps the schedule, export style, passed toggle and model on a second run", () => {
    const config = configFromForm(formFromConfig(saved), saved);
    expect(config).toEqual(saved);
  });

  // M — Many: switching provider uses that provider's preset
  it("uses the preset model when the provider changes", () => {
    const config = configFromForm({ ...formFromConfig(saved), provider: "gemini" }, saved);
    expect(config.ai).toEqual({ provider: "gemini", model: "gemini-3.5-flash-lite", base_url: "https://generativelanguage.googleapis.com/v1beta/openai" });
  });

  // B — Boundary: titles are trimmed and blank lines dropped; a bad radius falls back to 25
  it("cleans titles and numbers", () => {
    const config = configFromForm({ ...EMPTY_FORM, titlesRaw: " Head of Design \n\nVP Design", hubRadius: "far" }, {});
    expect(config.preferences?.titles).toEqual(["Head of Design", "VP Design"]);
    expect(config.preferences?.locations?.hub_radius_miles).toBe(25);
  });
});

describe("fillFormFromResume", () => {
  // O — One: an empty form takes everything the resume has
  it("fills empty fields from a resume", () => {
    const form = fillFormFromResume(EMPTY_FORM, resume());
    expect(form).toMatchObject({ firstName: "Grace", lastName: "Hopper", email: "grace@example.com", hubCity: "Arlington", hubState: "VA", titlesRaw: "Rear Admiral" });
  });

  // I — Interface: what the person typed or saved stays
  it("never overwrites a filled field", () => {
    const form = fillFormFromResume(formFromConfig(saved), resume());
    expect(form).toEqual(formFromConfig(saved));
  });

  // E — Exceptions: a resume with no location or titles leaves those fields alone
  it("skips what the resume left out", () => {
    const form = fillFormFromResume(EMPTY_FORM, resume({ location: undefined, titles: [] }));
    expect([form.hubCity, form.titlesRaw]).toEqual(["", ""]);
  });
});

describe("configFromForm and the metro area", () => {
  const withMetro: AppConfig = { ...saved, preferences: { ...saved.preferences, locations: { ...saved.preferences!.locations, hub_metro: "Metro, MO" } } };
  it("keeps it while the hub city is the same, and drops it when that changes", () => {
    const form = formFromConfig(withMetro);
    expect(configFromForm(form, withMetro).preferences?.locations?.hub_metro).toBe("Metro, MO");
    expect(configFromForm({ ...form, hubCity: "Denver" }, withMetro).preferences?.locations?.hub_metro).toBeUndefined();
  });
});
