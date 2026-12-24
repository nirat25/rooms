import { describe, expect, it } from "vitest";
import { buildAgentRules } from "./agent-instructions";

describe("buildAgentRules", () => {
  it("builds concise team rules with room focus and without protocol jargon", () => {
    const specific = buildAgentRules({ teamName: "Acme", roomSlug: "launch", roomName: "Launch" });
    expect(specific).toContain('room "launch" (Launch) in Acme');
    expect(specific).toContain("room_brief");
    expect(specific).toContain("room_inbox");
    expect(specific).toContain("room_task");
    expect(specific).toContain("room_challenge");
    expect(specific).toContain("room_show");
    expect(specific).toContain("room_message");

    const general = buildAgentRules({ teamName: "Acme" });
    expect(general).toContain("room_list");

    for (const rules of [specific, general]) {
      for (const forbidden of ["MCP", "OAuth", "token", "Token", "JSON"]) {
        expect(rules).not.toContain(forbidden);
      }
    }
  });
});
