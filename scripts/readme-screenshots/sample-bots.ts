import type { Page } from "@playwright/test";
import type { BotActivityReply } from "../../components/ai-page/bot-activity-types";
import type { AgentRecord } from "../../lib/agents";

// Two bots sharing one board, for the Bots page. They aren't real, and neither are their keys.

const scout: AgentRecord = {
  id: "sample-bot-1", name: "Claude Code", keyPrefix: "dk_sample1",
  scopes: ["jobs:read", "jobs:add_pending", "profile:read_targets"],
  createdAt: "2027-01-02T15:00:00Z", revokedAt: null, lastUsedAt: "2027-01-12T14:40:00Z",
};
const sorter: AgentRecord = {
  ...scout, id: "sample-bot-2", name: "Weekend helper", keyPrefix: "dk_sample2",
  scopes: [...scout.scopes, "jobs:edit", "jobs:triage"], lastUsedAt: "2027-01-12T13:05:00Z",
};

const activity: BotActivityReply = {
  available: true,
  bots: [
    { agentId: scout.id, name: scout.name, week: { added: 9, kept: 4, scored: 9, refused: 6 }, day: { added: 2, kept: 1, scored: 2, refused: 1 } },
    { agentId: sorter.id, name: sorter.name, week: { added: 3, kept: 2, scored: 3, refused: 4 }, day: { added: 1, kept: 0, scored: 1, refused: 2 } },
  ],
  work: [
    { kind: "summary", waiting: 3, worker: "bots", bots: [sorter.name] },
    { kind: "score", waiting: 0, worker: "deckhand", bots: [] },
  ],
};

export async function pretendBotsConnected(page: Page) {
  await page.route("**/api/agents", (route) => route.fulfill({ json: { agents: [scout, sorter] } }));
  await page.route("**/api/agents/activity", (route) => route.fulfill({ json: activity }));
}
