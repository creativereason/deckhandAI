import { describe, expect, it } from "vitest";
import { networkSearchUrl, parseLinkedInCompany, peopleSearchUrl } from "@/lib/linkedin-company";

const SEARCH = "https://www.linkedin.com/search/results/people/";

describe("parseLinkedInCompany", () => {
  it("returns null when given nothing", () => {
    expect(parseLinkedInCompany("  ")).toBeNull();
  });
  it("reads the company number from a search filtered to one company", () => {
    expect(parseLinkedInCompany(`${SEARCH}?keywords=Design%20recruiter&origin=FACETED_SEARCH&currentCompany=%5B%221234567%22%5D`)).toBe("1234567");
  });
  it.each([
    ["https://www.linkedin.com/company/harborline/", "harborline"],
    ["https://uk.linkedin.com/company/Harborline/people/?keywords=recruiter", "harborline"],
    ["linkedin.com/company/1234567", "1234567"],
    ["https://www.linkedin.com/company/caf%C3%A9-co/", "café-co"],
  ])("reads the company from %s", (link, company) => {
    expect(parseLinkedInCompany(link)).toBe(company);
  });
  it.each([
    `${SEARCH}?keywords=recruiter`,
    `${SEARCH}?currentCompany=%5B%221%22%2C%222%22%5D`,
    "https://www.linkedin.com/in/priya-example/",
    "https://www.linkedin.com/company/",
    "https://www.linkedin.com/company/a%2Fb/",
    "https://www.linkedin.com/company/%E0%A4%A/",
    "https://linkedin.com.example.com/company/harborline",
    "https://notlinkedin.com/company/harborline",
    "javascript:alert(1)//linkedin.com/company/x",
    "harborline",
  ])("refuses %s", (link) => {
    expect(parseLinkedInCompany(link)).toBeNull();
  });
});

describe("peopleSearchUrl", () => {
  const search = { label: "All recruiters", words: "recruiter", exact: 'recruiter OR "talent acquisition"' };
  const params = (url: string) => new URL(url).searchParams;

  it("searches by the company's name when no company is saved", () => {
    expect(params(peopleSearchUrl(search, "Harborline", null)).get("keywords")).toBe("recruiter Harborline");
  });
  it("filters by the company's number and leaves its name out of the words", () => {
    const query = params(peopleSearchUrl(search, "Harborline", "1234567"));
    expect(query.get("currentCompany")).toBe('["1234567"]');
    expect(query.get("keywords")).toBe('recruiter OR "talent acquisition"');
  });
  it("uses the company page's People tab when only the page name is known", () => {
    expect(peopleSearchUrl(search, "Harborline", "harborline")).toBe("https://www.linkedin.com/company/harborline/people/?keywords=recruiter");
  });
  it("sends no keywords when looking for everyone", () => {
    const everyone = { label: "Everyone", words: "" };
    expect(params(peopleSearchUrl(everyone, "Harborline", "1234567")).has("keywords")).toBe(false);
    expect(peopleSearchUrl(everyone, "Harborline", "harborline")).toBe("https://www.linkedin.com/company/harborline/people/");
  });
  it("builds a link that reads back as the same company", () => {
    for (const company of ["1234567", "harborline", "café-co"]) {
      expect(parseLinkedInCompany(peopleSearchUrl(search, "Harborline", company))).toBe(company);
    }
  });
});

describe("networkSearchUrl", () => {
  const params = (url: string) => Object.fromEntries(new URL(url).searchParams);

  it("looks for the company's name among connections when no company is saved", () => {
    expect(params(networkSearchUrl("connections", "Harborline", null))).toEqual({ keywords: '"Harborline"', network: '["F"]', origin: "FACETED_SEARCH" });
  });
  it("filters by the company's number when it is known", () => {
    expect(params(networkSearchUrl("introductions", "Harborline", "1234567"))).toEqual({ currentCompany: '["1234567"]', network: '["S"]', origin: "FACETED_SEARCH" });
  });
  it("uses the name when only the page name is known, because that page can't filter by connection", () => {
    expect(params(networkSearchUrl("connections", "Harborline", "harborline")).keywords).toBe('"Harborline"');
  });
  it("leaves out notes and quotes that would match nobody", () => {
    expect(params(networkSearchUrl("connections", 'The "Best" Co (undisclosed client)', null)).keywords).toBe('"The Best Co"');
  });
});
