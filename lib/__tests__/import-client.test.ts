import { afterEach, describe, expect, it, vi } from "vitest";
import { saveChoices } from "@/lib/import-client";

const changes = { titles: ["CTO"], targetCompanies: [], avoidCompanies: [], dealBreakers: [], strengths: [], writingStyle: ["Plain"], roles: [] };

afterEach(() => vi.unstubAllGlobals());

describe("saveChoices", () => {
  it("writes nothing when saved settings and profile suddenly read as empty", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const had = { hadConfig: true, hadProfile: true };
    expect(await saveChoices({ changes, jobs: [], had })).toEqual({ answers: "failed", jobs: [] });
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "PUT")).toEqual([]);
  });
});
