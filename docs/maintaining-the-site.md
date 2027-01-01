# Maintaining the docs site

For maintainers. This page is left out of the site.

The site is built with VitePress from the Markdown in `docs/`. It has its own package and lockfile in this folder, so neither the root `pnpm install` nor the Vercel deploy installs it.

```bash
cd docs
pnpm install
pnpm dev       # preview while writing
pnpm build     # fails on a dead link
pnpm preview   # serve the built site
```

The build doesn't check `#section` anchors, so click those yourself after renaming a heading.

## Writing

- Keep file paths. The app and older installs link to them on GitHub.
- Use plain Markdown, so pages read well on GitHub too.
- Link to files outside `docs/` with a relative path. The site turns it into a GitHub link.
- Link to pages left out of the site (`roadmap.md`, `build-plan.md`, `plan-*.md`, `updating-ai-models.md`, this page) with a full GitHub URL.
- Add a new page to the sidebar in `.vitepress/config.mts` and to `index.md`.
- A change to a screen updates its page in the same pull request.

## Turn the site on

GitHub Pages is off until the repository owner does both of these:

1. In **Settings > Pages**, set **Source** to **GitHub Actions**.
2. In **Settings > Secrets and variables > Actions > Variables**, add `DOCS_SITE` with the value `true`.

Then run the **Docs** workflow from the Actions tab, or push a docs change to `main`. The site appears at `https://creativereason.github.io/deckhandAI/`. After that, the README's links can point there.

To turn it off, delete the variable and unpublish the site under **Settings > Pages**.
