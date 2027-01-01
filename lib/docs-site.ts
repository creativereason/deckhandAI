// The published guide, built from docs/ (see docs/maintaining-the-site.md). Client-safe.
export const DOCS_URL = "https://creativereason.github.io/deckhandAI/";

/** A page of the guide by its path in docs/, without ".md". */
export const docsPage = (path: string): string => `${DOCS_URL}${path}`;
