import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchWatchList, runWatchCheck } from "@/lib/watch-client";

afterEach(() => vi.unstubAllGlobals());

describe("watch client", () => {
  // O
  it("posts whether to check everything", async () => {
    const http = vi.fn(async () => new Response(JSON.stringify({ added: 0, companies: [], needsTitles: false })));
    vi.stubGlobal("fetch", http);
    vi.stubGlobal("window", { dispatchEvent: vi.fn() });
    await runWatchCheck(true);
    expect(http).toHaveBeenCalledWith("/api/watch-companies", expect.objectContaining({ method: "POST", body: "{\"force\":true}" }));
  });

  // E
  it("passes on the server's explanation", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ error: "Not set up." }), { status: 503 }));
    await expect(fetchWatchList()).rejects.toThrow("Not set up.");
  });
});
