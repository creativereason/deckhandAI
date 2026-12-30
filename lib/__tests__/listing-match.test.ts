import { describe, expect, it } from "vitest";
import { bestMatch, cleanJobUrl, listingKeys, matchListings } from "@/lib/listing-match";

const listing = (company: string, role: string, url?: string) => ({ company, role, url });

describe("cleanJobUrl", () => {
  // Z — Zero
  it("returns an empty string unchanged", () => {
    expect(cleanJobUrl("")).toBe("");
  });

  // O — One
  it("removes utm parameters", () => {
    expect(cleanJobUrl("https://jobs.lever.co/acme/1?utm_source=a&utm_medium=b")).toBe("https://jobs.lever.co/acme/1");
  });

  // M — Many
  it("removes LinkedIn's alert email parameters", () => {
    const url = "https://www.linkedin.com/jobs/view/42/?trackingId=a&refId=b&lipi=c&midToken=d&midSig=e&trk=f&trkEmail=g&eid=h&otpToken=i";

    expect(cleanJobUrl(url)).toBe("https://www.linkedin.com/jobs/view/42/");
  });

  it("turns a LinkedIn email link into the plain job link", () => {
    expect(cleanJobUrl("https://www.linkedin.com/comm/jobs/view/4012345678/?trackingId=x")).toBe("https://www.linkedin.com/jobs/view/4012345678");
  });

  // B — Boundary: parameters that name the job stay
  it.each([
    "https://boards.greenhouse.io/acme/jobs?gh_jid=123",
    "https://www.indeed.com/viewjob?jk=abc123",
    "https://acme.wd1.myworkdayjobs.com/en-US/External/job/Remote/Director_R-1",
    "https://careers.acme.com/job?refId=R100",
    "https://careers.acme.com/job?eid=55",
    "https://www.linkedin.com/jobs/search/?currentJobId=42",
  ])("leaves %s as it is", (url) => {
    expect(cleanJobUrl(url)).toBe(url);
  });

  it("keeps the job id and the rest of the query exactly, dropping only tracking", () => {
    expect(cleanJobUrl("https://www.indeed.com/viewjob?jk=abc&from=serp&tk=1x&utm_campaign=y#top")).toBe("https://www.indeed.com/viewjob?jk=abc#top");
    expect(cleanJobUrl("https://x.test/a?q=a%20b+c&gh_src=zz")).toBe("https://x.test/a?q=a%20b+c");
  });

  it("changes nothing the second time", () => {
    const once = cleanJobUrl("https://www.linkedin.com/comm/jobs/view/42?trk=a");

    expect(cleanJobUrl(once)).toBe(once);
  });

  it.each([
    "https://t.ladders.co/abc?utm_source=x",
    "https://email.lensa.com/ls/click?upn=abc&utm_source=x",
    "https://cts.indeed.com/v1/abc?utm_source=x",
    "https://to.indeed.com/abc?utm_source=x",
  ])("leaves the redirect link %s alone", (url) => {
    expect(cleanJobUrl(url)).toBe(url);
  });

  // E — Exception
  it.each(["not a url", "javascript:alert(1)?utm_source=x", "mailto:a@b.test?utm_source=x"])("returns %s unchanged", (url) => {
    expect(cleanJobUrl(url)).toBe(url);
  });
});

describe("matchListings", () => {
  // Z — Zero
  it("never matches blank names", () => {
    expect(matchListings(listing("", ""), listing("", ""))).toBe("different");
    expect(matchListings(listing("...", "-"), listing("?", "|"))).toBe("different");
  });

  // O — One
  it("says same for the same cleaned URL, whatever the names say", () => {
    expect(matchListings(listing("A", "B", "https://x.test/1?utm_source=a"), listing("C", "D", "https://x.test/1/"))).toBe("same");
  });

  it("treats a LinkedIn email link and the public link as the same", () => {
    const email = listing("A", "B", "https://www.linkedin.com/comm/jobs/view/42/?trk=x");

    expect(matchListings(email, listing("C", "D", "https://linkedin.com/jobs/view/42"))).toBe("same");
  });

  // M — Many: real cases
  it.each([
    [["Tailspin Toys, Inc", "Designer"], ["Tailspin Toys", "Designer"]],
    [["Acme", "Sr Director, User Experience"], ["Acme", "Sr. Director, User Experience"]],
    [["Fabrikam, Inc", "Designer"], ["Fabrikam", "Designer"]],
    [["Blue Yonder Air, LLC", "Director Product Design"], ["Blue Yonder Air", "Director of Product Design"]],
    [["Acme", "Director \u2013 Design"], ["Acme", "Director - Design"]],
    [["Acme Corp.", "Jr. UX & UI Designer"], ["acme", "junior UX and UI designer"]],
    [["The Acme Company L.L.C.", "Senior Designer"], ["Acme Company", "Sr Designer"]],
  ])("treats %j and %j as the same job when a link is missing", ([c1, r1], [c2, r2]) => {
    expect(matchListings(listing(c1, r1), listing(c2, r2, "https://x.test/1"))).toBe("same");
  });

  // B — Boundary
  it("says possible when the names agree but both links differ", () => {
    expect(matchListings(listing("Fabrikam, Inc", "Designer", "https://x.test/1"), listing("Fabrikam", "Designer", "https://x.test/2"))).toBe("possible");
  });

  it("says at most possible for word order alone", () => {
    expect(matchListings(listing("Acme", "Design Director"), listing("Acme", "Director of Design"))).toBe("possible");
  });

  it.each([
    [["Acme", "Director, Product Design"], ["Acme", "Senior Director, Product Design"]],
    [["Acme", "Director, Product Design"], ["Acme", "Director, Product Management"]],
    [["Acme", "Designer"], ["Acme Labs", "Designer"]],
    [["The Limited", "Designer"], ["The Inc", "Designer"]],
    [["Acme", "C++ Engineer"], ["Acme", "C# Engineer"]],
    [["Acme", "Engineer II"], ["Acme", "Engineer III"]],
    [["Incorp", "Designer"], ["Corp", "Designer"]],
  ])("says different for %j and %j", ([c1, r1], [c2, r2]) => {
    expect(matchListings(listing(c1, r1), listing(c2, r2))).toBe("different");
  });

  it("does not strip a company name down to nothing", () => {
    expect(listingKeys(listing("Inc.", "x")).company).toBe("inc");
    expect(listingKeys(listing("The", "x")).company).toBe("the");
  });
});

describe("why two listings match", () => {
  const tracked = (role: string, url: string, id = role) => ({ id, keys: listingKeys(listing("Acme", role, url)) });
  const reasonFor = (role: string, url: string, row = tracked("Director of Design", "https://x.test/1")) =>
    bestMatch(listing("Acme", role, url), [row])?.reason;

  it("says url, names or word-order", () => {
    expect(reasonFor("Anything", "https://x.test/1")).toBe("url");
    expect(reasonFor("Director of Design", "https://x.test/2")).toBe("names");
    expect(reasonFor("Director of Design", "")).toBe("names");
    expect(reasonFor("Design Director", "https://x.test/2")).toBe("word-order");
  });

  it("prefers a names match to a word-order match, even an archived one", () => {
    const rows = [tracked("Design Director", "https://x.test/1", "order"), { ...tracked("Director of Design", "https://x.test/2", "names"), archived: true }];

    expect(bestMatch(listing("Acme", "Director of Design", "https://x.test/3"), rows)).toMatchObject({ reason: "names", found: { id: "names" } });
  });
});

describe("bestMatch", () => {
  const row = (id: string, url: string, archived = false, role = "Designer") => ({ id, company: "Acme", role, url, archived });

  it("returns nothing when there is nothing to compare with", () => {
    expect(bestMatch(listing("Acme", "Designer"), [])).toBeUndefined();
  });

  it("prefers same over possible, then a job on the board over an archived one", () => {
    const rows = [row("possible", "https://x.test/9"), row("archived", "https://x.test/1", true), row("live", "https://x.test/1")];

    expect(bestMatch(listing("Acme", "Designer", "https://x.test/1"), rows.map((r) => ({ ...r, keys: listingKeys(r) })))).toMatchObject({ match: "same", found: { id: "live" } });
    expect(bestMatch(listing("Acme", "Designer", "https://x.test/1"), rows.slice(0, 2).map((r) => ({ ...r, keys: listingKeys(r) })))).toMatchObject({ match: "same", found: { id: "archived" } });
  });
});
