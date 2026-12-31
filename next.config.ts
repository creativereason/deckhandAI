import type { NextConfig } from "next";

// AI setup, search and bots moved out of Settings. Saved links and bookmarks still work.
const MOVED = [
  ["/settings/model", "/ai/setup"],
  ["/settings/search", "/ai/setup"],
  ["/settings/agents", "/ai/bots"],
];

const nextConfig: NextConfig = {
  redirects: async () => MOVED.map(([source, destination]) => ({ source, destination, permanent: false })),
  // Lets a second dev server (screenshots, redesign work) run beside the one on :3000.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["playwright"],
  // CLAUDE.md is this repo's guide for agents, so Next.js should not write its own AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  allowedDevOrigins: ["192.168.4.20"],
};

export default nextConfig;
