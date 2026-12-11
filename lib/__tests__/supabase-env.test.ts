import { describe, expect, it } from "vitest";
import { supabaseCredentials, supabaseServerKey } from "@/lib/supabase-env";

describe("supabaseServerKey", () => {
  // Z — Zero
  it("returns undefined when neither key name is set", () => {
    expect(supabaseServerKey({})).toBeUndefined();
  });

  // O — One: the name a manual setup uses
  it("reads SUPABASE_SERVICE_ROLE_KEY", () => {
    expect(supabaseServerKey({ SUPABASE_SERVICE_ROLE_KEY: "manual" })).toBe("manual");
  });

  // O — One: the name the Vercel Marketplace integration syncs
  it("reads SUPABASE_SECRET_KEY", () => {
    expect(supabaseServerKey({ SUPABASE_SECRET_KEY: "from-vercel" })).toBe("from-vercel");
  });

  // B — Boundary: an existing manual setup keeps its key if the integration is added later
  it("prefers SUPABASE_SERVICE_ROLE_KEY when both are set", () => {
    expect(supabaseServerKey({ SUPABASE_SERVICE_ROLE_KEY: "manual", SUPABASE_SECRET_KEY: "from-vercel" })).toBe(
      "manual",
    );
  });

  // B — Boundary: an empty manual value must not hide the integration's key
  it("falls through an empty SUPABASE_SERVICE_ROLE_KEY", () => {
    expect(supabaseServerKey({ SUPABASE_SERVICE_ROLE_KEY: "", SUPABASE_SECRET_KEY: "from-vercel" })).toBe(
      "from-vercel",
    );
  });
});

describe("supabaseCredentials", () => {
  // Z — Zero
  it("returns null with no settings", () => {
    expect(supabaseCredentials({})).toBeNull();
  });

  // E — Exception: half a configuration is no configuration
  it.each([
    [{ SUPABASE_URL: "https://x.supabase.co" }],
    [{ SUPABASE_SECRET_KEY: "secret" }],
  ])("returns null when only one half is set (%o)", (env) => {
    expect(supabaseCredentials(env)).toBeNull();
  });

  // S — Simple: the integration's names produce usable credentials
  it("returns the url and key from the integration's names", () => {
    expect(supabaseCredentials({ SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEY: "secret" })).toEqual({
      url: "https://x.supabase.co",
      key: "secret",
    });
  });
});
