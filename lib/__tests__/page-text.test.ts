// @vitest-environment node
import { describe, expect, it } from "vitest";
import { pageText } from "@/lib/page-text";

const article = `Harborline makes software. ${"More about ports. ".repeat(20)}`;

describe("pageText", () => {
  it("returns an empty string when the page is empty", () => {
    expect(pageText("", 100)).toBe("");
  });
  it("returns the main part without menus or footers", () => {
    const text = pageText(`<nav>Menu one</nav><MAIN><aside>Ads</aside><nav>Tools</nav><p>${article}</p></MAIN><footer>Legal</footer>`, 5000);
    expect(text).toContain("Harborline makes software.");
    expect(text).not.toMatch(/Menu|Ads|Tools|Legal/);
  });
  it("returns the description first when the page has one", () => {
    expect(pageText(`<meta content="Port software, it's good." name="description"><p>${article}</p>`, 5000)).toMatch(/^Port software, it's good\.\nHarborline/);
  });
  it("returns the whole page when its main part is almost empty", () => {
    expect(pageText(`<main></main><div>${article}</div>`, 5000)).toContain("Harborline");
  });
  it("returns no more than the limit", () => {
    expect(pageText(article, 50)).toHaveLength(50);
  });
  it("returns quickly when the page never closes its tags", () => {
    const started = performance.now();
    pageText("<nav ".repeat(300_000), 100);
    expect(performance.now() - started).toBeLessThan(3000);
  });
});
