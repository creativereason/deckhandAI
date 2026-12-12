import { beforeEach, describe, expect, it, vi } from "vitest";
import { aiKeyStatus, canStoreAiKey, deleteAiKey, hasAiKey, resolveAiKey, saveAiKey } from "@/lib/ai-key";
import { openSecret, sealSecret, secretBoxKey } from "@/lib/secret-box";

const maybeSingle = vi.fn();
const upsert = vi.fn();
const remove = vi.fn();
vi.mock("@/lib/supabase", () => ({
  getSupabase: () => ({
    from: (table: string) => ({
      select: () => ({ eq: (_c: string, name: string) => ({ maybeSingle: () => maybeSingle(table, name) }) }),
      upsert: (row: unknown) => upsert(table, row),
      delete: () => ({ eq: (_c: string, name: string) => remove(table, name) }),
    }),
  }),
}));

const SERVER_KEY = "sb_secret_test";
const boxKey = secretBoxKey(SERVER_KEY);

function useSupabase() {
  vi.stubEnv("SUPABASE_URL", "https://x.supabase.co");
  vi.stubEnv("SUPABASE_SECRET_KEY", SERVER_KEY);
}

beforeEach(() => {
  vi.unstubAllEnvs();
  for (const name of ["AI_API_KEY", "SUPABASE_URL", "SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY", "GITHUB_DATA_REPO", "DATA_BACKEND"]) {
    vi.stubEnv(name, "");
  }
  maybeSingle.mockReset().mockResolvedValue({ data: null, error: null });
  upsert.mockReset().mockResolvedValue({ error: null });
  remove.mockReset().mockResolvedValue({ error: null });
});

describe("canStoreAiKey", () => {
  // Z — Zero: a GitHub data repo has nowhere safe to keep a key
  it("is false without Supabase", () => {
    expect(canStoreAiKey()).toBe(false);
  });

  // O — One
  it("is true with Supabase", () => {
    useSupabase();
    expect(canStoreAiKey()).toBe(true);
  });
});

describe("resolveAiKey", () => {
  // Z — Zero
  it("is empty when no key is set anywhere", async () => {
    expect(await resolveAiKey()).toBe("");
    expect(maybeSingle).not.toHaveBeenCalled();
  });

  // O — One: the environment wins and the database is never asked
  it("uses AI_API_KEY from the environment first", async () => {
    useSupabase();
    vi.stubEnv("AI_API_KEY", " sk-env ");
    expect(await resolveAiKey()).toBe("sk-env");
    expect(maybeSingle).not.toHaveBeenCalled();
  });

  // M — Many: a stored key is used when the environment has none
  it("opens the stored key when the environment has none", async () => {
    useSupabase();
    maybeSingle.mockResolvedValue({ data: { ciphertext: sealSecret("sk-stored", boxKey) }, error: null });
    expect(await resolveAiKey()).toBe("sk-stored");
    expect(maybeSingle).toHaveBeenCalledWith("app_secrets", "ai-api-key");
  });

  // E — Exceptions: a key sealed under an old server key, or a missing table, reads as no key
  it("is empty when the stored key can't be opened", async () => {
    useSupabase();
    maybeSingle.mockResolvedValue({ data: { ciphertext: sealSecret("sk", secretBoxKey("old")) }, error: null });
    expect(await resolveAiKey()).toBe("");
  });

  it("is empty when the database read fails", async () => {
    useSupabase();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    maybeSingle.mockResolvedValue({ data: null, error: { message: "relation does not exist" } });
    expect(await resolveAiKey()).toBe("");
  });
});

describe("hasAiKey", () => {
  it("follows resolveAiKey", async () => {
    expect(await hasAiKey()).toBe(false);
    vi.stubEnv("AI_API_KEY", "sk-env");
    expect(await hasAiKey()).toBe(true);
  });
});

describe("aiKeyStatus", () => {
  // Z — Zero
  it("reports nothing configured on a GitHub setup", async () => {
    expect(await aiKeyStatus()).toEqual({ configured: false, source: null, storable: false });
  });

  // O — One
  it("reports an environment key", async () => {
    vi.stubEnv("AI_API_KEY", "sk-env");
    expect(await aiKeyStatus()).toEqual({ configured: true, source: "env", storable: false });
  });

  // M — Many
  it("reports a stored key", async () => {
    useSupabase();
    maybeSingle.mockResolvedValue({ data: { ciphertext: sealSecret("sk-stored", boxKey) }, error: null });
    expect(await aiKeyStatus()).toEqual({ configured: true, source: "stored", storable: true });
  });
});

describe("saveAiKey", () => {
  // O — One: what reaches the database is sealed, and opens back to the key
  it("stores the key sealed", async () => {
    useSupabase();
    await saveAiKey(" sk-new ");
    const [table, row] = upsert.mock.calls[0] as [string, { name: string; ciphertext: string }];
    expect(table).toBe("app_secrets");
    expect(row.name).toBe("ai-api-key");
    expect(row.ciphertext).not.toContain("sk-new");
    expect(openSecret(row.ciphertext, boxKey)).toBe("sk-new");
  });

  // E — Exceptions
  it("refuses without Supabase", async () => {
    await expect(saveAiKey("sk")).rejects.toThrow(/AI_API_KEY/);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("explains a failed write", async () => {
    useSupabase();
    upsert.mockResolvedValue({ error: { message: "relation \"app_secrets\" does not exist" } });
    await expect(saveAiKey("sk")).rejects.toThrow(/Couldn't save the key.*app_secrets/);
  });
});

describe("deleteAiKey", () => {
  it("removes the stored key", async () => {
    useSupabase();
    await deleteAiKey();
    expect(remove).toHaveBeenCalledWith("app_secrets", "ai-api-key");
  });

  it("does nothing without Supabase", async () => {
    await deleteAiKey();
    expect(remove).not.toHaveBeenCalled();
  });

  it("explains a failed delete", async () => {
    useSupabase();
    remove.mockResolvedValue({ error: { message: "boom" } });
    await expect(deleteAiKey()).rejects.toThrow(/Couldn't remove the key: boom/);
  });
});
