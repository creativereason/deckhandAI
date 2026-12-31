import { afterEach, describe, expect, it, vi } from "vitest";
import { readLocalDemoFixtureRaw } from "@/lib/demo-fixtures";
import { contactStore } from "@/lib/contacts-store";

afterEach(() => vi.unstubAllEnvs());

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
