import { describe, expect, it } from "vitest";
import { toSlug } from "@/lib/download";

describe("toSlug", () => {
  it("returns an empty string when given nothing but punctuation", () => {
    expect(toSlug("", " ")).toBe("");
  });
  it("joins a company and role", () => {
    expect(toSlug("Harborline", "Head of Design")).toBe("harborline-head-of-design");
  });
  it("leaves no dash at either end", () => {
    expect(toSlug("(Harborline)", "UX / UI!")).toBe("harborline-ux-ui");
  });
});
