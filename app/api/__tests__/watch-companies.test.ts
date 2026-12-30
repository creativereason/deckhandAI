import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/watch-companies/route";
import { checkWatched, watchedRows } from "@/lib/watch-check";
import { WatchNotSetUpError } from "@/lib/watch-store";

vi.mock("@/lib/watch-check", () => ({ checkWatched: vi.fn(), watchedRows: vi.fn(), defaultWatchDeps: () => ({}) }));

const post = (body: string) => POST(new NextRequest("http://localhost/api/watch-companies", { method: "POST", body }));

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(checkWatched).mockReset().mockResolvedValue({ added: 1, companies: [], needsTitles: false });
  vi.mocked(watchedRows).mockReset().mockResolvedValue({ companies: [], needsTitles: false });
});

describe("/api/watch-companies", () => {
  // Z
  it("refuses an empty body", async () => {
    expect((await post("")).status).toBe(400);
    expect(checkWatched).not.toHaveBeenCalled();
  });

  // O
  it("runs a check", async () => {
    const res = await post(JSON.stringify({ force: true }));
    expect(await res.json()).toEqual({ added: 1, companies: [], needsTitles: false });
    expect(checkWatched).toHaveBeenCalledWith({ force: true }, {});
  });

  it("lists the companies", async () => {
    expect(await (await GET()).json()).toEqual({ companies: [], needsTitles: false });
  });

  // E
  it("refuses unknown fields", async () => {
    expect((await post(JSON.stringify({ force: true, url: "https://x.example" }))).status).toBe(400);
  });

  it("does not check in the demo", async () => {
    vi.stubEnv("DEMO_MODE", "true");
    expect((await post(JSON.stringify({ force: true }))).status).toBe(403);
    expect(checkWatched).not.toHaveBeenCalled();
  });

  it("explains a missing table", async () => {
    vi.mocked(checkWatched).mockRejectedValue(new WatchNotSetUpError());
    const res = await post(JSON.stringify({ force: false }));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/migration/);
  });
});
