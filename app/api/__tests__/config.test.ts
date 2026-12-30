import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, PUT } from "@/app/api/config/route";
import { readSavedConfig, writeConfig } from "@/lib/config-repository";

vi.mock("@/lib/config-repository", () => ({
  readSavedConfig: vi.fn(),
  writeConfig: vi.fn(),
}));

const ORIGINAL_ENV = { ...process.env };

beforeEach(() => {
  delete process.env.AI_PROVIDER;
  delete process.env.AI_MODEL;
  delete process.env.AI_BASE_URL;
});

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe("GET /api/config", () => {
  // E — Exception: a page would save an empty answer back over the real settings
  it("answers 503 when the saved config can't be read", async () => {
    vi.mocked(readSavedConfig).mockResolvedValue(null);

    const res = await GET();

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "Couldn't read your settings. Try again." });
  });

  describe("when AI_MODEL is set in the environment", () => {
    it("reports the env model as effective while leaving the stored config untouched", async () => {
      vi.mocked(readSavedConfig).mockResolvedValue({ ai: { provider: "anthropic", model: "claude-sonnet-4-5" } });
      process.env.AI_MODEL = "claude-haiku-5-5";

      const body = await (await GET()).json();

      expect(body.ai.model).toBe("claude-sonnet-4-5");
      expect(body.ai_effective).toEqual({ provider: "anthropic", model: "claude-haiku-5-5" });
      expect(body.ai_env_locked).toEqual({ provider: false, model: true, base_url: false });
    });
  });

  describe("when no AI env vars are set", () => {
    it("reports the stored config as effective and locks nothing", async () => {
      vi.mocked(readSavedConfig).mockResolvedValue({ ai: { provider: "openai", model: "gpt-4o" } });

      const body = await (await GET()).json();

      expect(body.ai_effective).toEqual({ provider: "openai", model: "gpt-4o" });
      expect(body.ai_env_locked).toEqual({ provider: false, model: false, base_url: false });
    });
  });
});

describe("AI key status in GET /api/config", () => {
  // Z — Zero
  it("reports no key on a setup without one", async () => {
    vi.mocked(readSavedConfig).mockResolvedValue({});
    vi.stubEnv("AI_API_KEY", "");
    vi.stubEnv("DATA_BACKEND", "github");

    const body = await (await GET()).json();

    expect(body.ai_key_configured).toBe(false);
    expect(body.ai_key_source).toBeNull();
    expect(body.ai_key_storable).toBe(false);
    vi.unstubAllEnvs();
  });

  // O — One
  it("reports a key from the environment", async () => {
    vi.mocked(readSavedConfig).mockResolvedValue({});
    vi.stubEnv("AI_API_KEY", "sk-env");

    const body = await (await GET()).json();

    expect(body.ai_key_configured).toBe(true);
    expect(body.ai_key_source).toBe("env");
    vi.unstubAllEnvs();
  });
});

describe("PUT /api/config", () => {
  // I — Interface: display-only fields that GET adds are never written back
  it("drops the read-only fields before saving", async () => {
    const req = new Request("http://localhost/api/config", {
      method: "PUT",
      body: JSON.stringify({ candidate: { name: "Ada" }, ai_key_configured: true, ai_key_source: "env", ai_key_storable: false, ai_effective: {}, ai_env_locked: {} }),
    });

    await PUT(req as unknown as Parameters<typeof PUT>[0]);

    expect(writeConfig).toHaveBeenCalledWith({ candidate: { name: "Ada" } });
  });
});
