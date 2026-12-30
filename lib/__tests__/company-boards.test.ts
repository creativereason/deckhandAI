import { describe, expect, it } from "vitest";
import { boardFromUrl, boardKey } from "@/lib/company-boards";

describe("boardFromUrl", () => {
  // Z
  it("finds no board in an empty link", () => {
    expect(boardFromUrl("")).toBeUndefined();
    expect(boardFromUrl(undefined)).toBeUndefined();
  });

  // O
  it("reads a Greenhouse board from its hosted page", () => {
    expect(boardFromUrl("https://boards.greenhouse.io/acme")).toEqual({ provider: "greenhouse", token: "acme" });
  });

  // M
  it.each([
    ["job-boards.greenhouse.io/acme/jobs/123", "greenhouse:acme"],
    ["https://job-boards.eu.greenhouse.io/acme", "greenhouse:acme"],
    ["https://boards.eu.greenhouse.io/acme?gh_src=x", "greenhouse:acme"],
    ["https://boards.greenhouse.io/embed/job_board?for=acme", "greenhouse:acme"],
    ["https://boards.greenhouse.io/embed/job_board/js?for=acme", "greenhouse:acme"],
    ["https://boards-api.greenhouse.io/v1/boards/acme/jobs", "greenhouse:acme"],
    ["https://jobs.lever.co/acme/abc-123", "lever:acme"],
    ["https://jobs.eu.lever.co/acme", "lever-eu:acme"],
    ["https://api.eu.lever.co/v0/postings/acme", "lever-eu:acme"],
    ["https://jobs.ashbyhq.com/Acme%20Labs", "ashby:acme labs"],
    ["https://api.ashbyhq.com/posting-api/job-board/acme.ai", "ashby:acme.ai"],
  ])("reads %s", (url, key) => {
    expect(boardKey(boardFromUrl(url)!)).toBe(key);
  });

  // B: only the boards' own hosts count
  it.each([
    "https://careers.acme.com/jobs?gh_jid=12",
    "https://jobs.lever.co.evil.example/acme",
    "https://evil.example/jobs.lever.co/acme",
    "https://jobs.lever.co/",
    "https://boards.greenhouse.io/embed/job_board",
    "ftp://jobs.lever.co/acme",
    "not a url at all",
  ])("finds no board in %s", (url) => {
    expect(boardFromUrl(url)).toBeUndefined();
  });

  // E: a board name that could change the address is refused
  it.each(["https://jobs.lever.co/%2e%2e", "https://jobs.lever.co/a%2Fb", "https://jobs.lever.co/a%3Fx=1", "https://jobs.lever.co/%E0%A4%A", `https://jobs.lever.co/${"a".repeat(101)}`])("refuses %s", (url) => {
    expect(boardFromUrl(url)).toBeUndefined();
  });
});
