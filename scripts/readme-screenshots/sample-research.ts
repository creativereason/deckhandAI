import type { Page } from "@playwright/test";
import type { BriefReply } from "../../lib/company-brief-types";
import type { Contact } from "../../lib/contacts";

// A finished company brief and two contacts for Cedar & Vale, which isn't a real company.
// Nothing is looked up: the pictures show what the screens look like once someone has done it.

const SITE = "https://cedarvale.example";
const NEWS = "https://buildersweekly.example";

const brief: BriefReply = {
  status: { available: true, estimateUsd: 0.03 },
  brief: {
    site: "cedarvale.example",
    researchedAt: "2027-01-11T15:00:00Z",
    brief: {
      about: { text: "Cedar & Vale makes planning software for home builders. Builders use it to schedule crews, order materials and share progress with buyers.", sources: [{ url: `${SITE}/about`, label: "Cedar & Vale, About" }] },
      stage: { value: "Series B, $32 million", sourceUrl: `${NEWS}/cedar-vale-series-b`, sourceLabel: "Builders Weekly", date: "2026-09" },
      size: { value: "140 people", sourceUrl: `${SITE}/about`, sourceLabel: "Cedar & Vale, About" },
      layoffs: null,
      news: [
        { value: "Cedar & Vale opens its planning tools to remodelers", sourceUrl: `${NEWS}/cedar-vale-remodelers`, sourceLabel: "Builders Weekly", date: "2026-11-18" },
        { value: "Cedar & Vale raises $32 million to grow its product team", sourceUrl: `${NEWS}/cedar-vale-series-b`, sourceLabel: "Builders Weekly", date: "2026-09-09" },
      ],
      openRoles: { count: 12, sourceUrl: `${SITE}/careers`, sourceLabel: "Cedar & Vale careers" },
      careersUrl: `${SITE}/careers`,
    },
  },
};

const contact = (id: string, name: string, title: string, reason: string): Contact => ({
  id, name, title, reason, companyKey: "cedar vale", company: "Cedar & Vale", link: "", note: "",
  sourceUrl: `${SITE}/team`, sourceLabel: "Cedar & Vale, Team", origin: "search", jobId: null,
  messagedOn: null, createdAt: "2027-01-11T15:00:00Z",
});

const contacts = [
  { ...contact("sample-1", "Priya Example", "Design Recruiter", "Hires for design roles."), messagedOn: "2027-01-11" },
  contact("sample-2", "Jordan Sample", "VP of Product", "Likely leads the team this role is on."),
];

export async function pretendResearched(page: Page) {
  await page.route("**/api/company-brief?*", (route) => route.fulfill({ json: brief }));
  await page.route("**/api/contacts?*", (route) => route.fulfill({ json: { contacts } }));
  await page.route("**/api/contacts/draft", (route) => route.fulfill({ json: { available: true } }));
  await page.route("**/api/contacts/find", (route) => route.fulfill({ json: { available: true, estimateUsd: 0.02, home: "Austin, TX" } }));
}
