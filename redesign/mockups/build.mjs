// Renders the mockups to static HTML with the app's real components and compiled tokens.
// Usage: node redesign/mockups/build.mjs <out-dir>
import { createRequire } from "node:module";
import { mkdirSync, readdirSync, writeFileSync, readFileSync } from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "../..");
const out = path.resolve(process.argv[2]);
mkdirSync(out, { recursive: true });
const req = createRequire(path.join(root, "package.json"));
const store = path.join(root, "node_modules/.pnpm");
const inStore = (prefix, name) => req(path.join(store, readdirSync(store).filter((d) => d.startsWith(prefix)).sort().at(-1), "node_modules", name));
const esbuild = inStore("esbuild@", "esbuild");
const postcss = inStore("postcss@8.5", "postcss");
const tailwind = req("@tailwindcss/postcss");

const bundle = path.join(out, "screens.cjs");
await esbuild.build({
  stdin: { contents: `import * as a from "./screens"; import * as b from "./bots"; import * as c from "./deleted"; import * as d from "./people"; export const screens = { ...a, ...b, ...c, ...d }; export { renderToStaticMarkup } from "react-dom/server"; export { createElement } from "react";`, resolveDir: import.meta.dirname, loader: "ts" },
  bundle: true, platform: "node", format: "cjs", outfile: bundle, jsx: "automatic", alias: { "@": root }, define: { "process.env.NODE_ENV": '"production"' }, logLevel: "error",
  plugins: [{ name: "link", setup(b) { b.onResolve({ filter: /^next\/link$/ }, () => ({ path: "link", namespace: "stub" })); b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: `import {createElement} from "react"; export default (p)=>createElement("a",p)`, resolveDir: root })); } }],
});
const { screens, renderToStaticMarkup, createElement } = req(bundle);
const source = path.join(root, "app/globals.css");
let css = (await postcss([tailwind({ base: root })]).process(readFileSync(source, "utf8"), { from: source })).css;
css = css.replace(/(^|\n)(\s*):root\s*\{/g, "$1$2:root, .dh {") + `\n.dh{--font-sans:"IBM Plex Sans",system-ui,sans-serif;--font-mono:"IBM Plex Mono",ui-monospace,monospace;font-family:var(--font-sans);font-size:.875rem;line-height:1.25rem;color:var(--foreground);background:var(--background)}\n`;
writeFileSync(path.join(out, "mockups.css"), css);
const html = Object.fromEntries(Object.entries(screens).filter(([, v]) => typeof v === "function").map(([k, v]) => [k, renderToStaticMarkup(createElement(v))]));
writeFileSync(path.join(out, "screens.json"), JSON.stringify(html));
console.log(Object.keys(html).join(" "), `css ${Math.round(css.length / 1024)}KB`);
