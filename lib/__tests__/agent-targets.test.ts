import { describe, expect, it } from "vitest";
import { targetsFrom } from "@/lib/agent-targets";

const EMPTY = { titles: [], salary: {}, location: {}, companies: [] };

describe("targetsFrom", () => {
  // Z — Zero
  it("returns empty lists for an empty config", () => {
    expect(targetsFrom({})).toEqual(EMPTY);
  });

  // M — Many
  it("returns the search targets", () => {
    const targets = targetsFrom({
      preferences: {
        titles: ["Head of Design", "VP Design"],
        salary: { min_fte: 175000, min_contract_hourly: 85 },
        open_to_contract: true,
        locations: { remote: true, hybrid: false, hub_city: "Austin", hub_state: "TX", hub_radius_miles: 30 },
      },
      search_companies: [{ company: "Acme", careers_url: "https://acme.test/careers" }],
    });

    expect(targets).toEqual({
      titles: ["Head of Design", "VP Design"],
      salary: { minFte: 175000, minContractHourly: 85 },
      location: { remote: true, hybrid: false, hubCity: "Austin", hubState: "TX", radiusMiles: 30 },
      openToContract: true,
      companies: ["Acme"],
    });
  });

  // B — Boundary: only listed fields leave, however deeply something else is tucked in
  it("never passes on anything else in the config", () => {
    const config = {
      candidate: { name: "SECRET-name", email: "SECRET@x.test", phone: "SECRET-phone", linkedin: "SECRET-li" },
      preferences: {
        titles: ["Designer", { email: "SECRET-title" }],
        salary: { min_fte: 1, current: "SECRET-pay" },
        locations: { hub_city: "Austin", hub_zip: "SECRET-zip", address: "SECRET-street" },
        resume: "SECRET-resume",
      },
      search_companies: [{ company: "Acme", contact: "SECRET-contact" }, { careers_url: "https://SECRET.test" }],
      ai: { provider: "custom", base_url: "https://SECRET-key.test" },
      work_history: "SECRET-history",
    };

    const targets = targetsFrom(config as never);

    expect(JSON.stringify(targets)).not.toContain("SECRET");
    expect(targets.titles).toEqual(["Designer"]);
    expect(targets.companies).toEqual(["Acme"]);
  });

  // E — Exception: a hand-edited config can hold the wrong types
  it("ignores values of the wrong type", () => {
    const config = { preferences: { titles: "Designer", salary: { min_fte: "lots" }, locations: { remote: "yes", hub_city: 5 }, open_to_contract: "no" }, search_companies: "Acme" };

    expect(targetsFrom(config as never)).toEqual(EMPTY);
  });
});
