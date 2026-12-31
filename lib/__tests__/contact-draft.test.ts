import { describe, expect, it } from "vitest";
import { buildContactMessages } from "@/lib/contact-draft";

describe("a recipient with no job title", () => {
  it("leaves out how they turned up, which would read badly in a message", () => {
    const reason = "Came up in a search for recruiters";
    const prompt = (title: string) => JSON.stringify(buildContactMessages({ name: "Ann Lee", title, reason, note: "" }, { company: "Harborline", role: "Designer" } as never, {} as never));
    expect(prompt("Recruiter")).toContain(reason);
    expect(prompt("")).not.toContain(reason);
  });
});
