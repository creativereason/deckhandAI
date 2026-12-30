export interface AiTab {
  label: string;
  href: string;
  /** Pages with no tab of their own that belong under this one. */
  also?: string[];
}

export const AI_TABS: AiTab[] = [
  { label: "Overview", href: "/ai" },
  { label: "Bots", href: "/ai/bots", also: ["/ai/who-does-what"] },
  { label: "Usage and cost", href: "/ai/usage" },
  { label: "Setup", href: "/ai/setup" },
];
