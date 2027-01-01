import { afterEach, describe, expect, it, vi } from "vitest";
import { readLocalDemoFixtureRaw } from "@/lib/demo-fixtures";
import { contactStore } from "@/lib/contacts-store";

afterEach(() => vi.unstubAllEnvs());

describe("the sample data for the docs pictures", () => {
  // Real companies must never appear in the pictures, so every link goes to a reserved .example address.
  it("uses only made-up companies", () => {
    vi.stubEnv("DEMO_PERSONA", "guide");
    const board = JSON.parse(readLocalDemoFixtureRaw("data/jobs.json")) as Record<string, { company: string; url: string }[]>;
    const jobs = Object.values(board).flat();
    expect(jobs.length).toBeGreaterThan(10);
    expect(jobs.filter((job) => !new URL(job.url).hostname.endsWith(".example"))).toEqual([]);
  });

  it("shares the default demo's candidate", () => {
    vi.stubEnv("DEMO_PERSONA", "guide");
    expect(JSON.parse(readLocalDemoFixtureRaw("data/profile.json")).name).toBe("Alex Chen");
  });
});

describe("sample data with no file of its own", () => {
  it("returns an empty object for a settings file", () => {
    expect(readLocalDemoFixtureRaw("data/company-links.json")).toBe("{}");
  });

  it("lists no contacts instead of failing", async () => {
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv("DEMO_PERSONA", "design");
    vi.stubEnv("DATA_BACKEND", "github");
    expect(await contactStore().list("harborline")).toEqual([]);
  });
});
