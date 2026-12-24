/**
 * Build copy-ready team operating rules for AI clients (CLAUDE.md, AGENTS.md,
 * .cursorrules, or Claude and ChatGPT Project instructions).
 *
 * Keep this free of protocol jargon ("MCP", "OAuth", "token", "JSON") so the
 * Connect page stays in plain language.
 */
export function buildAgentRules(opts: { teamName: string; roomSlug?: string; roomName?: string }): string {
  const slug = opts.roomSlug?.trim();
  const team = opts.teamName.trim() || "our team";
  const scope = slug
    ? `room "${slug}"${opts.roomName ? ` (${opts.roomName})` : ""} in ${team}`
    : `our ${team} rooms`;

  return [
    `# Working with ${team} in Rooms`,
    `- Coordinate project work in ${scope} via the connected \`rooms\` server.`,
    slug
      ? `- At the start of a session, call \`room_brief\` and \`room_inbox\` for \`${slug}\` before planning.`
      : `- At the start of a session, call \`room_list\`, then \`room_brief\` and \`room_inbox\` for the active room before planning.`,
    `- Before working on a task, call \`room_task\` with action \`claim\` so a teammate's AI does not duplicate it.`,
    `- Record key findings, quotes, assumptions, or risks with \`room_post\` (kind \`evidence\`) linked to the decision or task.`,
    `- If you disagree with a claim or decision, dispute it with \`room_challenge\` rather than staying silent.`,
    `- Before changing direction, call \`room_show\` on the relevant decision to check its basis and what depends on it.`,
    `- On hand-off or completion, summarize with \`room_message\` and mark claimed tasks \`done\` with \`room_task\`.`,
  ].join("\n");
}
