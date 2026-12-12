import { afterEach, describe, expect, it, vi } from "vitest";
import { importResume } from "@/lib/resume-import-client";

const result = { candidate: { name: "Ada", email: "", phone: "", website: "", linkedin: "" }, titles: [], profile: {} };

function respond(body: string, status = 200) {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(body, { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function sentForm(fetchMock: ReturnType<typeof respond>): FormData {
  return fetchMock.mock.calls[0][1]?.body as FormData;
}

afterEach(() => vi.unstubAllGlobals());

describe("importResume", () => {
  // O — One: pasted text goes as a form field
  it("sends pasted text and returns what was found", async () => {
    const fetchMock = respond(JSON.stringify(result));
    expect(await importResume({ text: "Ada" })).toEqual({ ok: true, result });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/profile/import");
    expect(sentForm(fetchMock).get("text")).toBe("Ada");
  });

  // M — Many: a file wins over text
  it("sends a file instead of text when there is one", async () => {
    const fetchMock = respond(JSON.stringify(result));
    await importResume({ file: new File(["x"], "cv.pdf"), text: "ignored" });
    expect(sentForm(fetchMock).get("text")).toBeNull();
    expect(sentForm(fetchMock).get("file")).not.toBeNull();
  });

  // E — Exceptions
  it("passes on the server's explanation", async () => {
    respond('{"error":"No text was found in that file."}', 400);
    expect(await importResume({ text: "" })).toEqual({ ok: false, error: "No text was found in that file." });
  });

  it("names the status when the server gives no explanation", async () => {
    respond("oops", 504);
    expect(await importResume({ text: "Ada" })).toEqual({ ok: false, error: "Request failed (504)" });
  });

  it("explains a network failure", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    expect((await importResume({ text: "Ada" })).ok).toBe(false);
  });
});
