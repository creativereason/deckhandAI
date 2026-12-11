import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: () => undefined, set: () => undefined })) }));
vi.mock("iron-session", () => ({ getIronSession: vi.fn(async () => ({ authenticated: false })) }));

import { getIronSession } from "iron-session";
import { getSession, SESSION_OPTIONS } from "@/lib/auth";

afterEach(() => vi.unstubAllEnvs());

describe("SESSION_OPTIONS.password", () => {
  // O — One
  it("uses COOKIE_SECRET when it is set", () => {
    vi.stubEnv("COOKIE_SECRET", "c".repeat(40));
    expect(SESSION_OPTIONS.password).toBe("c".repeat(40));
  });

  // I — Interface: read on each use, so a one-click deploy's derived secret is picked up
  it("falls back to a secret derived from the Supabase server key", () => {
    vi.stubEnv("COOKIE_SECRET", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_example");
    expect(SESSION_OPTIONS.password).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("getSession", () => {
  it("opens the session cookie with the session options", async () => {
    expect(await getSession()).toEqual({ authenticated: false });
    expect(vi.mocked(getIronSession).mock.calls[0][1]).toBe(SESSION_OPTIONS);
  });
});
