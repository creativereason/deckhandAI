// What a bot needs to know to search, and nothing else. Every field below is copied by
// name, so anything new in the config stays private until someone lists it here.
import type { OpResult } from "@/lib/agent-job-ops";
import type { AppConfig } from "@/lib/config";
import { readConfig } from "@/lib/config-repository";

export interface AgentTargets {
  titles: string[];
  salary: { minFte?: number; minContractHourly?: number };
  location: { remote?: boolean; hybrid?: boolean; hubCity?: string; hubState?: string; radiusMiles?: number };
  openToContract?: boolean;
  companies: string[];
}

// The config can be edited by hand, so a value of the wrong type is left out rather than passed on.
const text = (value: unknown): string | undefined => (typeof value === "string" && value.trim() ? value : undefined);
const num = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);
const flag = (value: unknown): boolean | undefined => (typeof value === "boolean" ? value : undefined);
const texts = (value: unknown): string[] => (Array.isArray(value) ? value.flatMap((item) => text(item) ?? []) : []);

function companyNames(value: unknown): string[] {
  return Array.isArray(value) ? texts(value.map((entry) => entry?.company)) : [];
}

export function targetsFrom(config: AppConfig): AgentTargets {
  const { titles, salary, locations, open_to_contract } = config.preferences ?? {};
  return {
    titles: texts(titles),
    salary: { minFte: num(salary?.min_fte), minContractHourly: num(salary?.min_contract_hourly) },
    location: {
      remote: flag(locations?.remote),
      hybrid: flag(locations?.hybrid),
      hubCity: text(locations?.hub_city),
      hubState: text(locations?.hub_state),
      radiusMiles: num(locations?.hub_radius_miles),
    },
    openToContract: flag(open_to_contract),
    companies: companyNames(config.search_companies),
  };
}

export async function getTargetsOp(): Promise<OpResult> {
  return { status: 200, body: { targets: targetsFrom(await readConfig()) } };
}
