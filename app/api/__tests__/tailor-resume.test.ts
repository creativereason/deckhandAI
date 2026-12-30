import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/tailor-resume/route";
import { fetchGenerate } from "@/lib/model";
import { readDataFile } from "@/lib/data-store";

vi.mock("@/lib/ai-feature-gate", () => ({ refuseIfOff: vi.fn(async () => null) }));
vi.mock("@/lib/config-repository", () => ({ readConfig: vi.fn(async () => ({})) }));
vi.mock("@/lib/data-store", () => ({ readDataFile: vi.fn() }));
vi.mock("@/lib/model", () => ({ fetchGenerate: vi.fn() }));

const pool = Array.from({ length: 10 }, (_, i) => `Result ${i + 1}`);
const experience = [
  { company: "Harborline", role: "Director", start: "2024-10", end: null, bullets: pool },
  { company: "Tidewell", role: "Lead", start: "2001", end: "2005", bullets: pool },
];
const tailor = () => POST(new NextRequest("http://localhost/api/tailor-resume", { method: "POST", body: JSON.stringify({ company: "Fernwood", role: "VP" }) }));

beforeEach(() => vi.mocked(readDataFile).mockResolvedValue(JSON.stringify({ experience })));

describe("POST /api/tailor-resume", () => {
  it("offers every saved bullet and says how many to choose", async () => {
    vi.mocked(fetchGenerate).mockResolvedValue(JSON.stringify({ title: "VP", profileBullets: [], experience: [] }));
    await tailor();
    const prompt = vi.mocked(fetchGenerate).mock.calls[0][1].at(-1)?.content;
    expect(prompt).toContain("Director at Harborline (2024-10 to present; select 4 to 5 bullets)");
    expect(prompt).toContain("Lead at Tidewell (2001 to 2005; select 1 to 2 bullets)");
    expect(prompt).toContain("10. Result 10");
  });

  it("returns no more than the limit even when the AI sends everything back", async () => {
    vi.mocked(fetchGenerate).mockResolvedValue(JSON.stringify({ title: "VP", profileBullets: [], experience: experience.map(({ company, role, bullets }) => ({ company, role, bullets })) }));
    const body = await (await tailor()).json();
    expect(body.experience.map((e: { bullets: string[] }) => e.bullets.length)).toEqual([5, 2]);
  });
});
