// @vitest-environment node
// jsdom's File loses its contents when sent through a Request body, so this runs in Node like the server.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/profile/import/route";
import { hasAiKey } from "@/lib/ai-key";
import { readConfig } from "@/lib/config-repository";
import { fetchGenerate, missingKeyMessage } from "@/lib/model";

vi.mock("@/lib/ai-feature-gate", () => ({ refuseIfOff: vi.fn().mockResolvedValue(null), mayRunByItself: vi.fn().mockResolvedValue(true) }));
vi.mock("@/lib/ai-key", () => ({ hasAiKey: vi.fn() }));
vi.mock("@/lib/config-repository", () => ({ readConfig: vi.fn() }));
vi.mock("@/lib/model", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/model")>()),
  fetchGenerate: vi.fn(),
}));

const answer = JSON.stringify({
  candidate: { name: "Ada Lovelace", email: "ada@example.com", phone: "", website: "", linkedin: "" },
  titles: ["Head of Design"],
  profile: { name: "Ada Lovelace", experience: [{ company: "Analytical Co", role: "Design Director", start: "2021-03", end: null, bullets: [] }] },
});

function send(form: FormData): Request {
  return new Request("http://localhost/api/profile/import", { method: "POST", body: form });
}

function pasted(text: string): Request {
  const form = new FormData();
  form.set("text", text);
  return send(form);
}

beforeEach(() => {
  vi.mocked(hasAiKey).mockReset().mockResolvedValue(true);
  vi.mocked(readConfig).mockReset().mockResolvedValue({ ai: { provider: "anthropic" } });
  vi.mocked(fetchGenerate).mockReset().mockResolvedValue(answer);
});

describe("POST /api/profile/import", () => {
  // O — One: pasted text is read and the result comes back unsaved
  it("reads pasted resume text", async () => {
    const res = await POST(pasted("Ada Lovelace\n\n\nDesign Director"));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.candidate.email).toBe("ada@example.com");
    expect(body.profile.experience).toHaveLength(1);
    const [, messages, options] = vi.mocked(fetchGenerate).mock.calls[0];
    expect(messages[1].content).toContain("Ada Lovelace\n\nDesign Director");
    expect(options).toEqual({ feature: "resume-import", maxTokens: 8192 });
  });

  // M — Many: an uploaded file is read too
  it("reads an uploaded text file", async () => {
    const form = new FormData();
    form.set("file", new File(["Ada Lovelace from a file"], "cv.txt", { type: "text/plain" }));

    expect((await POST(send(form))).status).toBe(200);
    expect(vi.mocked(fetchGenerate).mock.calls[0][1][1].content).toContain("Ada Lovelace from a file");
  });

  // Z — Zero
  it("asks for a file or text when both are missing", async () => {
    const res = await POST(pasted("   "));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/Paste your resume text/);
    expect(fetchGenerate).not.toHaveBeenCalled();
  });

  // E — Exceptions
  it("needs an AI key", async () => {
    vi.mocked(hasAiKey).mockResolvedValue(false);
    const res = await POST(pasted("Ada"));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe(missingKeyMessage);
  });

  it("works with Ollama and no key", async () => {
    vi.mocked(hasAiKey).mockResolvedValue(false);
    vi.mocked(readConfig).mockResolvedValue({ ai: { provider: "ollama" } });
    expect((await POST(pasted("Ada"))).status).toBe(200);
  });

  it("refuses an unsupported file", async () => {
    const form = new FormData();
    form.set("file", new File(["x"], "cv.doc", { type: "application/msword" }));
    const res = await POST(send(form));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/PDF, a Word file/);
  });

  it("refuses a body that isn't a form", async () => {
    const res = await POST(new Request("http://localhost/api/profile/import", { method: "POST", body: "{}", headers: { "Content-Type": "application/json" } }));
    expect(res.status).toBe(400);
  });

  it("reports a provider failure", async () => {
    vi.mocked(fetchGenerate).mockRejectedValue(new Error("AI provider error 529: overloaded"));
    const res = await POST(pasted("Ada"));
    expect(res.status).toBe(502);
    expect((await res.json()).error).toMatch(/overloaded/);
  });
});
