/**
 * DECISIONS.md: a room's decisions as plain Markdown, to keep next to the code.
 * Pure and deterministic: the caller supplies the items, the names and the time.
 */
import type { Author, DecisionItem, Item, Link, MessageItem } from "./schemas";

export interface DecisionsMarkdownInput {
  roomName: string;
  /** The room's items. Decisions are listed; checks give "Revisit when" and evidence gives the links. */
  items: Item[];
  links?: Link[];
  personName: (personId: string) => string;
  /** Who made the latest decision. The item does not carry it; the decision log does. */
  decidedBy?: (decisionId: string) => Author | null | undefined;
  /** ISO time. Only the date is printed. */
  generatedAt: string;
}

// One line, and "<" escaped: a title must not open an HTML comment or tag that hides the rest of the file.
const oneLine = (s: string): string => s.replace(/\s+/g, " ").trim().replace(/</g, "\\<");
const day = (iso: string): string => iso.slice(0, 10);

/**
 * True for the reason a person gave when recording an outcome: their own comment on the decision,
 * written as they decided. An AI's decision carries its reason in the option summary instead.
 */
export function isDecisionReason(d: DecisionItem, decider: Author | null | undefined, m: MessageItem): boolean {
  return (
    !!decider && !decider.agentId && !m.author.agentId && m.author.personId === decider.personId &&
    m.parentId === d.id && !!d.decidedAt && m.createdAt >= d.decidedAt &&
    Date.parse(m.createdAt) - Date.parse(d.decidedAt) < 10_000
  );
}

export function renderDecisionsMarkdown(input: DecisionsMarkdownInput): string {
  const { items, links = [], personName } = input;
  const title = `# Decisions: ${oneLine(input.roomName)}`;
  const decisions = items.filter((i): i is DecisionItem => i.kind === "decision");
  if (decisions.length === 0) return `${title}\n\nNo decisions yet.\n`;

  const byId = new Map(items.map((i) => [i.id, i]));
  const out = [title, "", `Generated ${day(input.generatedAt)} from Rooms.`];

  const decided = decisions
    .filter((d) => d.status === "decided")
    .sort((a, b) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? "") || b.number - a.number);
  if (decided.length) out.push("", "## Decided");
  for (const d of decided) {
    out.push("", `### D-${d.number} ${oneLine(d.title)}`, "");
    const chosen = d.options.find((o) => o.id === d.chosenOptionId);
    if (chosen) out.push(`- Chose: ${oneLine(chosen.title)}`);
    if (d.decidedAt) out.push(`- When: ${day(d.decidedAt)}`);
    const by = input.decidedBy?.(d.id);
    if (by) out.push(`- By: ${oneLine(personName(by.personId))}`);
    const reason = items.find((i): i is MessageItem => i.kind === "message" && isDecisionReason(d, by, i));
    // An option made by a person has its title as its summary: that is not a reason.
    const why = reason?.body ?? (chosen && oneLine(chosen.summary) !== oneLine(chosen.title) ? chosen.summary : "");
    if (why) out.push(`- Why: ${oneLine(why)}`);
    for (const l of links) {
      if (l.toId !== d.id || (l.kind !== "supports" && l.kind !== "contradicts")) continue;
      const e = byId.get(l.fromId);
      if (e?.kind === "evidence") out.push(`- Evidence ${l.kind === "supports" ? "for" : "against"}: ${oneLine(e.body)}`);
    }
    const rest = d.options.filter((o) => o.id !== d.chosenOptionId);
    if (rest.length) {
      out.push("- Options not taken:");
      for (const o of rest) out.push(`  - ${oneLine(o.title)}${o.cut ? ` (cut: ${oneLine(o.cut.reason)})` : ""}`);
    }
    const checks = items
      .flatMap((i) => (i.kind === "check" && i.decisionId === d.id && !i.result ? [i] : []))
      .sort((a, b) => a.dueOn.localeCompare(b.dueOn));
    for (const c of checks) out.push(`- Revisit when: ${oneLine(c.condition)} (check on ${c.dueOn})`);
  }

  const open = decisions.filter((d) => d.status !== "decided").sort((a, b) => a.number - b.number);
  if (open.length) out.push("", "## Open", "");
  for (const d of open) {
    const options = d.options.map((o) => `${oneLine(o.title)}${o.cut ? " (cut)" : ""}`).join(" / ");
    out.push(`- D-${d.number} ${oneLine(d.title)}${d.status === "reopened" ? " (reopened)" : ""}${options ? `: ${options}` : ""}`);
  }

  return `${out.join("\n")}\n`;
}
