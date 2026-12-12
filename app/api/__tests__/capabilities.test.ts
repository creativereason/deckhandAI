import { describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/capabilities/route";
import { appCapabilities } from "@/lib/capabilities";

vi.mock("@/lib/capabilities", () => ({ appCapabilities: vi.fn() }));

describe("GET /api/capabilities", () => {
  it("returns what this install can do", async () => {
    const answer = { scraping: { canScrape: false, reason: "serverless", message: "no browser" }, braveSearch: false, agentApi: true };
    vi.mocked(appCapabilities).mockResolvedValue(answer as Awaited<ReturnType<typeof appCapabilities>>);

    const res = await GET();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(answer);
  });
});
