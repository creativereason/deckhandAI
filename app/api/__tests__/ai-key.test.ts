import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, POST } from "@/app/api/ai-key/route";
import { aiKeyStatus, canStoreAiKey, deleteAiKey, saveAiKey } from "@/lib/ai-key";
import { checkAiKey } from "@/lib/model";

vi.mock("@/lib/ai-key", () => ({
  aiKeyStatus: vi.fn(),
  canStoreAiKey: vi.fn(),
  deleteAiKey: vi.fn(),
  saveAiKey: vi.fn(),
}));
vi.mock("@/lib/model", () => ({ checkAiKey: vi.fn() }));

function post(body: unknown): Request {
  return new Request("http://localhost/api/ai-key", { method: "POST", body: JSON.stringify(body) });
}

const valid = { apiKey: "sk-ant-new", provider: "anthropic", model: "claude-sonnet-4-6" };

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv("AI_API_KEY", "");
  vi.mocked(canStoreAiKey).mockReset().mockReturnValue(true);
  vi.mocked(checkAiKey).mockReset().mockResolvedValue({ ok: true });
  vi.mocked(saveAiKey).mockReset().mockResolvedValue(undefined);
  vi.mocked(deleteAiKey).mockReset().mockResolvedValue(undefined);
});

describe("GET /api/ai-key", () => {
  it("reports the status without the key", async () => {
    vi.mocked(aiKeyStatus).mockResolvedValue({ configured: true, source: "stored", storable: true });
    expect(await (await GET()).json()).toEqual({ configured: true, source: "stored", storable: true });
  });
});

describe("POST /api/ai-key", () => {
  // O — One: a key that works is saved
  it("tries the key, then saves it", async () => {
    const res = await POST(post(valid));

    expect(res.status).toBe(200);
    expect(checkAiKey).toHaveBeenCalledWith({ provider: "anthropic", model: "claude-sonnet-4-6" }, "sk-ant-new");
    expect(saveAiKey).toHaveBeenCalledWith("sk-ant-new");
  });

  // E — Exceptions
  it("does not save a key the provider turns down", async () => {
    vi.mocked(checkAiKey).mockResolvedValue({ ok: false, error: "The provider turned this key down." });

    const res = await POST(post(valid));

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("The provider turned this key down.");
    expect(saveAiKey).not.toHaveBeenCalled();
  });

  it("rejects a body without a key", async () => {
    const res = await POST(post({ ...valid, apiKey: "  " }));

    expect(res.status).toBe(400);
    expect(checkAiKey).not.toHaveBeenCalled();
  });

  it("rejects an unknown provider", async () => {
    expect((await POST(post({ ...valid, provider: "other" }))).status).toBe(400);
  });

  it("refuses when the environment already sets the key", async () => {
    vi.stubEnv("AI_API_KEY", "sk-env");

    const res = await POST(post(valid));

    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/environment/);
    expect(checkAiKey).not.toHaveBeenCalled();
  });

  it("refuses on a setup that can't store a key", async () => {
    vi.mocked(canStoreAiKey).mockReturnValue(false);

    const res = await POST(post(valid));

    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/AI_API_KEY/);
  });

  it("reports a failed save", async () => {
    vi.mocked(saveAiKey).mockRejectedValue(new Error("Couldn't save the key: no table"));

    const res = await POST(post(valid));

    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("Couldn't save the key: no table");
  });
});

describe("DELETE /api/ai-key", () => {
  it("removes the stored key", async () => {
    expect((await DELETE()).status).toBe(200);
    expect(deleteAiKey).toHaveBeenCalled();
  });

  it("reports a failed removal", async () => {
    vi.mocked(deleteAiKey).mockRejectedValue(new Error("Couldn't remove the key: boom"));

    const res = await DELETE();

    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe("Couldn't remove the key: boom");
  });
});
