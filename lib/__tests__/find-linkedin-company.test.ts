import { describe, expect, it } from "vitest";
import { companyCandidates, companyPageQuery } from "@/lib/find-linkedin-company";

const page = (slug: string, title: string, snippet = "") => ({ url: `https://www.linkedin.com/company/${slug}`, title, snippet });
const slugs = (company: string, results: ReturnType<typeof page>[]) => companyCandidates(company, results).map((c) => c.linkedIn);

describe("companyPageQuery", () => {
  it("searches LinkedIn company pages for the name, without a note in brackets", () => {
    expect(companyPageQuery("Harborline (undisclosed client)")).toBe("Harborline site:linkedin.com/company");
  });
});

describe("companyCandidates", () => {
  it("finds nothing in no results", () => {
    expect(companyCandidates("Harborline", [])).toEqual([]);
  });
  it("reads the name and a plain description", () => {
    expect(companyCandidates("Harborline", [page("harborline", "Harborline | LinkedIn", "<strong>Harborline</strong> that&#x27;s built for boats")])).toEqual([
      { linkedIn: "harborline", name: "Harborline", about: "Harborline that's built for boats" },
    ]);
  });
  it("lists a company once, whatever country site or tracking code the link has", () => {
    const abroad = { ...page("", "Harborline | LinkedIn"), url: "https://ma.linkedin.com/company/harborline?trk=public_profile" };
    expect(slugs("Harborline", [page("harborline", "Harborline | LinkedIn"), abroad])).toEqual(["harborline"]);
  });
  it("puts exact names first and keeps every company that shares one", () => {
    const results = [page("harborline-labs", "Harborline Labs | LinkedIn"), page("harborline1", "Harborline, Inc. | LinkedIn"), page("harborline", "harborline | LinkedIn")];
    expect(slugs("Harborline", results)).toEqual(["harborline1", "harborline", "harborline-labs"]);
  });
  it("leaves out other names, sign-in pages, profiles and other sites", () => {
    const results = [
      page("harborlink", "Harborlink | LinkedIn"), page("harborline", "LinkedIn: Log In or Sign Up"),
      { ...page("", "Harborline Smith | LinkedIn"), url: "https://www.linkedin.com/in/harborline" },
      { ...page("", "Harborline"), url: "https://example.com/company/harborline" },
    ];
    expect(slugs("Harborline", results)).toEqual([]);
  });
  it("stops at four", () => {
    expect(slugs("Harborline", [1, 2, 3, 4, 5].map((n) => page(`harborline${n}`, "Harborline | LinkedIn")))).toHaveLength(4);
  });
});
