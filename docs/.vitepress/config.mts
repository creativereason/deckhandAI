import { existsSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type MarkdownRenderer } from "vitepress";

const REPO = "https://github.com/creativereason/deckhandAI";
const docsDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** The same anchors GitHub makes, so one `#section` link works in both places. */
const slugify = (heading: string) =>
  heading.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");

/**
 * A relative link to a file outside docs/ works on GitHub but not on the site, so point
 * it at GitHub. A link to a file that doesn't exist is left alone and fails the build.
 */
function linkRepoFiles(md: MarkdownRenderer) {
  md.core.ruler.push("repo-links", (state) => {
    const page = resolve(docsDir, state.env.relativePath ?? "index.md");
    for (const token of state.tokens.flatMap((t) => t.children ?? [])) {
      const href = token.type === "link_open" ? token.attrGet("href") : null;
      if (!href?.startsWith("../")) continue;
      const [path, anchor] = href.split("#");
      const target = resolve(dirname(page), path);
      if (target.startsWith(docsDir + sep) || !existsSync(target)) continue;
      const inRepo = relative(resolve(docsDir, ".."), target).split(sep).join("/");
      token.attrSet("href", `${REPO}/blob/main/${inRepo}${anchor ? `#${anchor}` : ""}`);
    }
  });
}

/** GitHub draws `- [ ]` as a box to tick; show a box here too, not the brackets. */
function taskBoxes(md: MarkdownRenderer) {
  md.core.ruler.push("task-boxes", (state) => {
    for (const token of state.tokens) {
      const first = token.children?.[0];
      if (first?.type === "text") first.content = first.content.replace(/^\[ \] /, "☐ ");
    }
  });
}

const page = (text: string, link: string) => ({ text, link });

const keys = [
  page("Google Gemini", "/keys/gemini"),
  page("Anthropic (Claude)", "/keys/anthropic"),
  page("OpenAI", "/keys/openai"),
  page("Grok (xAI)", "/keys/grok"),
  page("Brave Search (optional)", "/keys/brave"),
];

const guide = [
  page("1. Before you start", "/before-you-start"),
  page("2. Deploy", "/guide/deploy"),
  page("3. Sign in", "/guide/sign-in"),
  page("4. Add an AI key", "/guide/ai-key"),
  page("5. Add your resume", "/guide/resume"),
  page("6. Set job preferences", "/guide/preferences"),
  page("7. Find your first jobs", "/guide/first-jobs"),
  page("8. Sort the Inbox", "/guide/inbox"),
  page("9. Tailor a resume", "/guide/tailor"),
];

const reference = [
  page("AI providers and cost", "/reference/ai-providers"),
  page("Connect bots", "/reference/bots"),
  page("Use Deckhand from Claude", "/claude-quickstart"),
  page("Find jobs automatically", "/reference/finding-jobs"),
  page("Scheduled job search", "/scheduled-job-search"),
  page("Scheduled scraping", "/scheduled-scraping"),
  page("People and company research", "/reference/people"),
  page("Data and privacy", "/reference/data-and-privacy"),
  page("Database updates", "/reference/database-updates"),
  page("Settings and variables", "/reference/settings"),
  page("REST API and MCP server", "/agent-api"),
  page("Host a demo", "/reference/hosting-a-demo"),
];

export default defineConfig({
  // Without this, Vite finds the app's PostCSS config one folder up, whose plugins aren't installed here.
  vite: { css: { postcss: { plugins: [] } } },
  title: "Deckhand",
  description: "Set up and use Deckhand, a job search assistant you host yourself.",
  lang: "en-US",
  head: [["link", { rel: "icon", type: "image/svg+xml", href: "/deckhandAI/logo.svg" }]],
  base: "/deckhandAI/",
  // Plans and maintainer notes stay in the repository only. A link to one fails the build.
  srcExclude: ["roadmap.md", "build-plan.md", "plan-*.md", "updating-ai-models.md", "maintaining-the-site.md"],
  markdown: { anchor: { slugify }, headers: { slugify }, toc: { slugify }, config: (md) => { linkRepoFiles(md); taskBoxes(md); } },
  themeConfig: {
    logo: "/logo.svg",
    nav: [page("Get started", "/before-you-start"), page("Reference", "/reference/ai-providers"), page("Live demo", "https://deckhand-ai.vercel.app")],
    sidebar: [
      { text: "Get started", items: guide },
      { text: "Get a key", items: keys },
      { text: "Reference", items: reference },
    ],
    search: { provider: "local" },
    editLink: { pattern: `${REPO}/edit/main/docs/:path`, text: "Edit this page on GitHub" },
    socialLinks: [{ icon: "github", link: REPO }],
  },
});
