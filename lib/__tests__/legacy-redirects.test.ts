import { describe, expect, it } from "vitest";
import nextConfig from "@/next.config";

async function destinationOf(source: string) {
  const redirects = await nextConfig.redirects!();
  return redirects.find((r) => r.source === source);
}

describe("old settings addresses", () => {
  // Next keeps the query string on a redirect by itself, so the rules only name the path.
  it.each([
    ["/settings/model", "/ai/setup"],
    ["/settings/search", "/ai/setup"],
    ["/settings/agents", "/ai/bots"],
  ])("sends %s to %s, temporarily", async (from, to) => {
    expect(await destinationOf(from)).toEqual({ source: from, destination: to, permanent: false });
  });
});
