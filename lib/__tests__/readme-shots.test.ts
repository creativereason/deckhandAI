import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { README_SHOT_DIR, README_SHOTS, readmeImages, screenshotTarget } from "@/lib/readme-shots";

describe("readmeImages", () => {
  it("finds nothing in a README with no screenshots", () => {
    expect(readmeImages("# Deckhand\n\nNo pictures here.")).toEqual([]);
  });

  it("finds one screenshot", () => {
    expect(readmeImages('<img src="docs/screenshots/today--desktop.png" alt="Today">')).toEqual(["today--desktop.png"]);
  });

  it("finds a screenshot linked from a docs page", () => {
    expect(readmeImages("![Sign in](../screenshots/setup-sign-in--desktop.png)")).toEqual(["setup-sign-in--desktop.png"]);
  });

  it("lists each screenshot once, in order, and skips other images", () => {
    const md = [
      "![Board](docs/screenshots/board--desktop.png)",
      '<img src="docs/screenshots/today--desktop.png">',
      '<img src="docs/logo.png">',
      "![Board again](docs/screenshots/board--desktop.png)",
    ].join("\n");
    expect(readmeImages(md)).toEqual(["board--desktop.png", "today--desktop.png"]);
  });
});

describe("README_SHOTS", () => {
  it("covers every screenshot the README shows", () => {
    const readme = readFileSync(resolve(process.cwd(), "README.md"), "utf-8");
    const files = README_SHOTS.map((shot) => shot.file);
    expect(readmeImages(readme).filter((image) => !files.includes(image))).toEqual([]);
  });

  it("covers every screenshot the setup guide shows", () => {
    const guide = resolve(process.cwd(), "docs/guide");
    const files = README_SHOTS.map((shot) => shot.file);
    for (const page of readdirSync(guide)) {
      expect(readmeImages(readFileSync(resolve(guide, page), "utf-8")).filter((image) => !files.includes(image))).toEqual([]);
    }
  });

  it("has a picture saved for every shot", () => {
    const missing = README_SHOTS.filter((shot) => !existsSync(resolve(process.cwd(), README_SHOT_DIR, shot.file)));
    expect(missing).toEqual([]);
  });

  it("names each file once", () => {
    const files = README_SHOTS.map((shot) => shot.file);
    expect(new Set(files).size).toBe(files.length);
  });

  it("matches each file name to its device", () => {
    for (const shot of README_SHOTS) expect(shot.file.endsWith(`--${shot.device}.png`)).toBe(true);
  });
});

describe("screenshotTarget", () => {
  it("starts a local demo server when no URL is given", () => {
    expect(screenshotTarget({})).toEqual({ baseURL: "http://localhost:3791", startServer: true });
  });

  it("treats a blank URL as no URL", () => {
    expect(screenshotTarget({ SCREENSHOT_URL: "  " })).toEqual({ baseURL: "http://localhost:3791", startServer: true });
  });

  it("uses a running demo when a URL is given, without a trailing slash", () => {
    expect(screenshotTarget({ SCREENSHOT_URL: "https://deckhand-ai.vercel.app/" })).toEqual({ baseURL: "https://deckhand-ai.vercel.app", startServer: false });
  });

  it("accepts a local demo on another port", () => {
    expect(screenshotTarget({ SCREENSHOT_URL: "http://localhost:3000" })).toEqual({ baseURL: "http://localhost:3000", startServer: false });
  });

  it("refuses anything that isn't an http or https address", () => {
    expect(() => screenshotTarget({ SCREENSHOT_URL: "deckhand-ai.vercel.app" })).toThrow(/SCREENSHOT_URL/);
    expect(() => screenshotTarget({ SCREENSHOT_URL: "file:///etc/passwd" })).toThrow(/SCREENSHOT_URL/);
  });
});
