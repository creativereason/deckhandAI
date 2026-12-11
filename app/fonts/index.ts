import localFont from "next/font/local";

// Self-hosted rather than next/font/google: Google Fonts sometimes answers with
// extensionless /l/font?kit=…&skey=… URLs, and Turbopack's next/font/google loader
// fails the whole build on the "&" ("next/font/google queries have exactly one entry").
// Local files also mean a build never needs network access to Google.
// Latin subset from Fontsource (@fontsource-variable/ibm-plex-sans 5.3.1,
// @fontsource/ibm-plex-mono 5.3.2), SIL Open Font License 1.1, see OFL.txt.

// IBM Plex, deliberately not Inter: the author's own site (creativereason.com) uses Inter,
// Bricolage Grotesque and JetBrains Mono, and this app should not look like it.
export const plexSans = localFont({
  src: [{ path: "./plex-sans-latin-wght.woff2", weight: "100 700", style: "normal" }],
  variable: "--font-sans",
  display: "swap",
  fallback: ["system-ui", "arial"],
});

export const plexMono = localFont({
  src: [
    { path: "./plex-mono-latin-400.woff2", weight: "400", style: "normal" },
    { path: "./plex-mono-latin-500.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-mono",
  display: "swap",
  fallback: ["ui-monospace", "monospace"],
});
