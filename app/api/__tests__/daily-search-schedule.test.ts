import { describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/schedules/daily-search/route";
import { runDailySearch } from "@/lib/daily-search";

vi.mock("@/lib/daily-search", () => ({ runDailySearch: vi.fn(async () => "ran") }));

describe("POST /api/schedules/daily-search", () => {
  // Z — Zero
  it("returns 400 and runs nothing when the request isn't a schedule run", async () => {
    const res = await POST(new Request("http://localhost/api/schedules/daily-search", { method: "POST" }));
    expect(res.status).toBe(400);
    expect(runDailySearch).not.toHaveBeenCalled();
  });

  // O — One: a real run hands on the time it was scheduled for
  it("returns 200 and runs the search for the scheduled time when Vercel calls it", async () => {
    const headers = {
      "ce-specversion": "1.0", "ce-type": "com.vercel.schedule.v1beta", "ce-source": "test", "ce-id": "run-1",
      "ce-vssscheduledat": "2030-03-04T12:00:00.000Z", "ce-vssscheduleid": "s-1", "ce-vssschedulename": "daily-search",
      "ce-vssnamespace": "default", "ce-vssschedulesource": "static", "ce-vssexpression": "0 7 * * 1-5",
    };
    const res = await POST(new Request("http://localhost/api/schedules/daily-search", { method: "POST", headers }));
    expect(res.status).toBe(200);
    expect(runDailySearch).toHaveBeenCalledWith(new Date("2030-03-04T12:00:00.000Z"));
  });
});
