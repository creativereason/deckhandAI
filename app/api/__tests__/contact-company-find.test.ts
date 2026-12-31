// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/contacts/company/find/route";
import { recordUsage } from "@/lib/usage-recorder";
import { searchWeb } from "@/lib/web-search";

vi.mock("@/lib/ai-feature-gate", () => ({ refuseIfOff: async () => null }));
vi.mock("@/lib/usage-recorder", () => ({ recordUsage: vi.fn() }));
vi.mock("@/lib/web-search", () => ({ searchWeb: vi.fn() }));

const find = (body: unknown) => POST(new NextRequest("http://localhost/api/contacts/company/find", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => { vi.clearAllMocks(); vi.stubEnv("BRAVE_SEARCH_API_KEY", "test"); });
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/contacts/company/find", () => {
  it.each([{}, { company: "" }, { company: "Harborline", extra: 1 }])("refuses %j without searching", async (body) => {
    expect((await find(body)).status).toBe(400);
    expect(searchWeb).not.toHaveBeenCalled();
  });
  it("answers with candidates and counts the search", async () => {
    vi.mocked(searchWeb).mockImplementation(async ({ onBilled }) => {
      onBilled?.();
      return { results: [{ url: "https://www.linkedin.com/company/harborline", title: "Harborline | LinkedIn", snippet: "Boats" }] };
    });
    expect(await (await find({ company: "Harborline" })).json()).toEqual({ candidates: [{ linkedIn: "harborline", name: "Harborline", about: "Boats" }] });
    expect(recordUsage).toHaveBeenCalledWith("find-people", expect.objectContaining({ searchService: "brave" }));
  });
  it("says a key is needed when there is none", async () => {
    vi.stubEnv("BRAVE_SEARCH_API_KEY", "");
    const response = await find({ company: "Harborline" });
    expect(response.status).toBe(409);
    expect((await response.json()).error).toContain("Brave Search key");
    expect(searchWeb).not.toHaveBeenCalled();
  });
  it("keeps a failed search's details out of the answer", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(searchWeb).mockResolvedValue({ error: "Web search returned 429" });
    const response = await find({ company: "Harborline" });
    expect(response.status).toBe(502);
    expect((await response.json()).error).not.toContain("429");
  });
});
