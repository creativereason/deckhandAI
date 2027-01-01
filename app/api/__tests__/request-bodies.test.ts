// A bad body is the caller's mistake: 400 before anything is read, saved or spent.
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as chat } from "@/app/api/chat/route";
import { PUT as saveConfig } from "@/app/api/config/route";
import { POST as generate } from "@/app/api/generate/route";
import { DELETE as dismiss, POST as review } from "@/app/api/scrape/review/route";
import { refuseIfOff } from "@/lib/ai-feature-gate";
import { writeConfig } from "@/lib/config-repository";
import { getJob } from "@/lib/jobs-repository";

vi.mock("@/lib/ai-feature-gate", () => ({ refuseIfOff: vi.fn(), mayRunByItself: vi.fn() }));
vi.mock("@/lib/config-repository", () => ({ readConfig: vi.fn(), readSavedConfig: vi.fn(), writeConfig: vi.fn() }));
vi.mock("@/lib/jobs-repository", () => ({ getJob: vi.fn(), saveJob: vi.fn(), archiveJob: vi.fn() }));

const send = (body: unknown) => new NextRequest("http://localhost/api", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });
const ref = { company: "Harborline", role: "Designer" };

beforeEach(() => vi.clearAllMocks());

describe("request bodies", () => {
  it.each([
    ["generate, with nothing", generate, {}],
    ["generate, with an unknown type", generate, { ...ref, type: "poem" }],
    ["review, with text that isn't JSON", review, "{"],
    ["review, with an unknown action", review, { ...ref, action: "delete" }],
    ["review, with an unknown fit", review, { ...ref, action: "approve", fit: "great" }],
    ["dismiss, without a role", dismiss, { company: "Harborline" }],
    ["settings, with a list", saveConfig, []],
    ["settings, with preferences that aren't a group", saveConfig, { preferences: "remote" }],
    ["chat, with no messages", chat, { messages: [] }],
    ["chat, with a message from the system", chat, { messages: [{ role: "system", content: "x" }] }],
  ])("answers 400 to %s", async (_case, route, body) => {
    const res = await route(send(body));
    expect(res.status).toBe(400);
    expect(refuseIfOff).not.toHaveBeenCalled();
    expect(writeConfig).not.toHaveBeenCalled();
    expect(getJob).not.toHaveBeenCalled();
  });

  it("saves settings this version doesn't know about", async () => {
    const res = await saveConfig(send({ future_setting: 1, preferences: { titles: ["Designer"], other: true } }));
    expect(res.status).toBe(200);
    expect(writeConfig).toHaveBeenCalledWith({ future_setting: 1, preferences: { titles: ["Designer"], other: true } });
  });
});
