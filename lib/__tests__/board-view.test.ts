import { describe, expect, it } from "vitest";
import { parseBoardView, boardViewSearch, parseInboxTab, inboxTabSearch, FIND_JOBS_HREF } from "@/lib/board-view";

describe("parseBoardView", () => {
  // Z — Zero
  it("returns the board when there is no query string", () => {
    expect(parseBoardView("")).toBe("board");
  });

  // O — One
  it("returns the inbox when the view parameter is inbox", () => {
    expect(parseBoardView("?view=inbox")).toBe("inbox");
  });

  // B — Boundary: anything unrecognised must fall back to the safe default
  it("returns the board for an unknown view value", () => {
    expect(parseBoardView("?view=settings")).toBe("board");
  });

  // M — Many: other parameters must not interfere
  it("finds the view parameter among other parameters", () => {
    expect(parseBoardView("?q=design&view=inbox")).toBe("inbox");
  });
});

describe("boardViewSearch", () => {
  // O — One
  it("adds the view parameter for the inbox", () => {
    expect(boardViewSearch("inbox", "")).toBe("?view=inbox");
  });

  // B — Boundary: the board is the default, so its URL stays clean
  it("removes the view parameter for the board", () => {
    expect(boardViewSearch("board", "?view=inbox")).toBe("");
  });

  // M — Many: switching view keeps any other parameter
  it("preserves other parameters when switching view", () => {
    expect(boardViewSearch("inbox", "?q=design")).toBe("?q=design&view=inbox");
    expect(boardViewSearch("board", "?q=design&view=inbox")).toBe("?q=design");
  });

  it("recognises the today view and keeps other parameters when switching to it", () => {
    expect(parseBoardView("?view=today")).toBe("today");
    expect(boardViewSearch("today", "?a=1")).toBe("?a=1&view=today");
  });
});

describe("boardViewSearch and the inbox tab", () => {
  // B — Boundary: changing view always lands on the inbox's first tab next time
  it("drops the inbox tab when switching view", () => {
    expect(boardViewSearch("board", "?view=inbox&tab=find")).toBe("");
    expect(boardViewSearch("inbox", "?view=today&tab=find")).toBe("?view=inbox");
  });
});

describe("parseInboxTab", () => {
  // Z — Zero
  it("returns review when there is no tab parameter", () => {
    expect(parseInboxTab("?view=inbox")).toBe("review");
  });

  // O — One
  it("returns find when the tab parameter is find", () => {
    expect(parseInboxTab("?view=inbox&tab=find")).toBe("find");
  });

  // B — Boundary
  it("returns review for an unknown tab value", () => {
    expect(parseInboxTab("?view=inbox&tab=settings")).toBe("review");
  });
});

describe("inboxTabSearch", () => {
  // O — One
  it("adds the tab parameter for Find jobs and keeps the view", () => {
    expect(inboxTabSearch("find", "?view=inbox")).toBe("?view=inbox&tab=find");
  });

  // B — Boundary: review is the default tab, so its URL carries no tab
  it("removes the tab parameter for review", () => {
    expect(inboxTabSearch("review", "?view=inbox&tab=find")).toBe("?view=inbox");
  });

  // I — Interface: the link other pages use opens the inbox on Find jobs
  it("builds the Find jobs link from the same parameters", () => {
    expect(parseBoardView(FIND_JOBS_HREF.slice(1))).toBe("inbox");
    expect(parseInboxTab(FIND_JOBS_HREF.slice(1))).toBe("find");
  });
});
