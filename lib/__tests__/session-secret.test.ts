import { describe, expect, it } from "vitest";
import { sessionSecret } from "@/lib/session-secret";

describe("sessionSecret", () => {
  // Z — Zero: nothing to sign cookies with, so iron-session reports the missing secret
  it("returns an empty string when there is no COOKIE_SECRET and no Supabase server key", () => {
    expect(sessionSecret({})).toBe("");
  });

  // O — One: a set COOKIE_SECRET is used as is
  it("uses COOKIE_SECRET when it is set", () => {
    const secret = "a".repeat(40);
    expect(sessionSecret({ COOKIE_SECRET: secret, SUPABASE_SECRET_KEY: "sb_secret_x" })).toBe(secret);
  });

  // O — One: a one-click deploy has no COOKIE_SECRET, so one is derived from the server key
  it("derives a 64-character secret from the integration's server key", () => {
    const secret = sessionSecret({ SUPABASE_SECRET_KEY: "sb_secret_example" });
    expect(secret).toMatch(/^[0-9a-f]{64}$/);
  });

  // I — Interface: the same key always gives the same secret, so sessions survive a redeploy
  it("derives the same secret from the same key", () => {
    const env = { SUPABASE_SERVICE_ROLE_KEY: "service-role-key" };
    expect(sessionSecret(env)).toBe(sessionSecret(env));
  });

  // B — Boundary: the secret is not the key itself, so a leaked cookie secret is not a database key
  it("never returns the server key itself", () => {
    const key = "k".repeat(64);
    expect(sessionSecret({ SUPABASE_SECRET_KEY: key })).not.toBe(key);
  });

  // M — Many: different keys give different secrets
  it("derives different secrets from different keys", () => {
    expect(sessionSecret({ SUPABASE_SECRET_KEY: "one" })).not.toBe(sessionSecret({ SUPABASE_SECRET_KEY: "two" }));
  });

  // E — Exceptions: an empty COOKIE_SECRET counts as unset
  it("ignores an empty COOKIE_SECRET", () => {
    expect(sessionSecret({ COOKIE_SECRET: "", SUPABASE_SECRET_KEY: "key" })).toMatch(/^[0-9a-f]{64}$/);
  });
});
