import { describe, expect, it } from "vitest";
import { DEFAULT_AGENT_SCOPES } from "@/lib/agent-scopes";
import { mcpAddCommand, NEW_BOT_SCOPES, offeredScopes, SCOPE_DESCRIPTIONS, toggleScope } from "@/lib/agent-settings";

describe("toggleScope", () => {
  it("returns a list holding only the scope when toggled on an empty list", () => {
    // Arrange
    const scopes: never[] = [];

    // Act
    const next = toggleScope(scopes, "jobs:read");

    // Assert
    expect(next).toEqual(["jobs:read"]);
  });

  it("removes the scope when it is already granted", () => {
    // Arrange
    const scopes = ["jobs:read", "jobs:edit"] as const;

    // Act
    const next = toggleScope(scopes, "jobs:edit");

    // Assert
    expect(next).toEqual(["jobs:read"]);
  });

  it("returns scopes in AGENT_SCOPES order regardless of the order they were toggled on", () => {
    // Arrange
    const scopes = ["jobs:archive", "jobs:read"] as const;

    // Act
    const next = toggleScope(scopes, "jobs:add_pending");

    // Assert
    expect(next).toEqual(["jobs:read", "jobs:add_pending", "jobs:archive"]);
  });

  describe("when the scope is the only one granted", () => {
    it("keeps it, because the server rejects an agent with no scopes", () => {
      // Arrange
      const scopes = ["jobs:read"] as const;

      // Act
      const next = toggleScope(scopes, "jobs:read");

      // Assert
      expect(next).toEqual(["jobs:read"]);
    });
  });
});

describe("mcpAddCommand", () => {
  it("returns a claude mcp add command pointing at the site's /api/mcp with the key as a Bearer header", () => {
    // Arrange
    const origin = "https://deckhand.example.com";

    // Act
    const command = mcpAddCommand(origin, "dk_abc123");

    // Assert
    expect(command).toBe(
      'claude mcp add --transport http deckhand https://deckhand.example.com/api/mcp --header "Authorization: Bearer dk_abc123"',
    );
  });
});

describe("profile:read_targets", () => {
  it("is labelled in plain words", () => {
    expect(SCOPE_DESCRIPTIONS["profile:read_targets"]).toBe("Read your target titles, pay floor and location");
  });

  it("is ticked for a new bot in the form, but not granted to a key made without choosing", () => {
    expect(NEW_BOT_SCOPES).toContain("profile:read_targets");
    expect(DEFAULT_AGENT_SCOPES).not.toContain("profile:read_targets");
  });
});

describe("offeredScopes", () => {
  it("leaves out permissions nothing uses yet", () => {
    expect(offeredScopes([])).not.toContain("jobs:evaluate");
    expect(offeredScopes([])).not.toContain("jobs:check_url");
  });

  it("still shows one a bot already holds, so it can be removed", () => {
    expect(offeredScopes(["jobs:evaluate"])).toContain("jobs:evaluate");
  });
});
