import { afterEach, describe, expect, it, vi } from "vitest";
import { dataBackend } from "@/lib/data-backend";

afterEach(() => vi.unstubAllEnvs());

describe("dataBackend", () => {
  // Z — Zero
  it("returns github when DATA_BACKEND is unset and Supabase is not configured", () => {
    vi.stubEnv("DATA_BACKEND", "");
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    expect(dataBackend()).toBe("github");
  });

  // O — One
  it("returns supabase when DATA_BACKEND is supabase", () => {
    vi.stubEnv("DATA_BACKEND", "supabase");
    expect(dataBackend()).toBe("supabase");
  });

  // O — One: a one-click Vercel deploy with the Supabase integration needs no DATA_BACKEND
  it("returns supabase when DATA_BACKEND is unset and the integration's settings are present", () => {
    vi.stubEnv("DATA_BACKEND", "");
    vi.stubEnv("GITHUB_DATA_REPO", "");
    vi.stubEnv("SUPABASE_URL", "https://x.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("SUPABASE_SECRET_KEY", "secret");
    expect(dataBackend()).toBe("supabase");
  });

  // B — Boundary: mid-migration, Supabase keys are set before the import runs,
  // so the app must keep reading the GitHub repo until DATA_BACKEND=supabase
  it("returns github when DATA_BACKEND is unset and a GitHub data repo is still configured", () => {
    vi.stubEnv("DATA_BACKEND", "");
    vi.stubEnv("GITHUB_DATA_REPO", "someone/deckhand-data");
    vi.stubEnv("SUPABASE_URL", "https://x.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "secret");
    expect(dataBackend()).toBe("github");
  });

  // B — Boundary: an explicit choice beats detection, so a rollback to GitHub keeps working
  it("returns github when DATA_BACKEND is github even with Supabase configured", () => {
    vi.stubEnv("DATA_BACKEND", "github");
    vi.stubEnv("SUPABASE_URL", "https://x.supabase.co");
    vi.stubEnv("SUPABASE_SECRET_KEY", "secret");
    expect(dataBackend()).toBe("github");
  });

  // B — Boundary: screenshot runs must never reach a real database
  it("returns github when local demo fixtures are active", () => {
    vi.stubEnv("DATA_BACKEND", "supabase");
    vi.stubEnv("DEMO_MODE", "true");
    vi.stubEnv("DEMO_PERSONA", "dev");
    expect(dataBackend()).toBe("github");
  });

  // E — Exception: a typo must fail loudly, not fall back silently
  it("throws when DATA_BACKEND is not a known backend", () => {
    vi.stubEnv("DATA_BACKEND", "supabse");
    expect(() => dataBackend()).toThrow(/DATA_BACKEND/);
  });
});
