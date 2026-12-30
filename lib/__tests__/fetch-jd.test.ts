import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchJdText } from "@/lib/fetch-jd";
import { fakeNetwork } from "@/lib/__tests__/helpers/fake-network";

afterEach(() => {
  vi.restoreAllMocks();
});

const ROLE_TEXT =
  "<main><h1>Senior Product Designer</h1><p>" +
  "Own design strategy for the platform team and lead discovery with customers. Qualifications: 7+ years of product design experience. ".repeat(6) +
  "</p></main>";

describe("fetchJdText", () => {
  // Z — Zero: a page that cannot be read gives an empty string, and nothing is requested for a refused link.
  it.each([
    "http://127.0.0.1/jobs/1",
    "http://10.0.0.5/jobs/1",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]/jobs/1",
  ])("returns an empty string and sends nothing for %s", async (url) => {
    const network = fakeNetwork({ pages: { [url]: { body: ROLE_TEXT } } });

    expect(await fetchJdText(url, undefined, network)).toBe("");
    expect(network.sent).toEqual([]);
  });

  // E — Exception: a name that resolves to a private address is refused, and the address is never shown.
  it("refuses a name that resolves to a loopback address without showing the address", async () => {
    const url = "https://jobs.internal.acme.example/jobs/1";
    const network = fakeNetwork({
      hosts: { "jobs.internal.acme.example": [{ address: "127.0.0.1", family: 4 }] },
      pages: { [url]: { body: ROLE_TEXT } },
    });

    const text = await fetchJdText(url, undefined, network);

    expect(network.sent.filter((sent) => sent.includes("internal"))).toEqual([]);
    expect(text).toBe("");
    expect(text).not.toContain("127.0.0.1");
  });

  // E — Exception: a refused link reads the same as a page that is not found.
  it("returns the same empty result for a refused link as for a missing page", async () => {
    const refused = await fetchJdText("http://10.0.0.5/jobs/1", undefined, fakeNetwork());
    const missing = await fetchJdText("https://jobs.example.com/missing", undefined, fakeNetwork());

    expect(refused).toBe(missing);
  });

  // E — Exception: the company homepage is a request too, so a private one is refused.
  it("refuses a company homepage that resolves to a private address", async () => {
    const network = fakeNetwork({
      hosts: { "acme.example": [{ address: "10.0.0.1", family: 4 }] },
      pages: { "https://acme.example": { body: ROLE_TEXT } },
    });

    const text = await fetchJdText("https://careers.acme.example/jobs/1", "Acme", network);

    expect(network.sent).not.toContain("https://acme.example/");
    expect(text).toBe("");
  });

  // B — Boundary: an address in the link is not a site, so no homepage is derived from it.
  it("does not derive a homepage from an IP address", async () => {
    const network = fakeNetwork();

    await fetchJdText("http://10.0.0.5/jobs/1", undefined, network);

    expect(network.sent).toEqual([]);
  });

  // S — Simple: an ordinary public job page is read through the safe network.
  it("returns the page text for an ordinary public page", async () => {
    const url = "https://jobs.example.com/designer";
    const network = fakeNetwork({ pages: { [url]: { body: ROLE_TEXT } } });

    const text = await fetchJdText(url, undefined, network);

    expect(network.sent).toEqual([url]);
    expect(text).toContain("Senior Product Designer");
    expect(text).toContain("Own design strategy");
  });
});
