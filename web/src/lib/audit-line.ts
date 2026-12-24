/** The admin log's actions and the plain sentence each one becomes. Safe on client and server. */

export type AuditAction =
  | "invite.made"
  | "invite.cancelled"
  | "member.joined"
  | "member.removed"
  | "member.left"
  | "reset.made"
  | "token.created"
  | "token.revoked"
  | "readlink.created"
  | "readlink.revoked"
  | "webhook.set"
  | "webhook.cleared"
  | "team.exported"
  | "plan.set";

export interface AuditLine {
  at: string;
  actorName: string;
  action: string;
  detail: Record<string, string>;
}

const room = (d: Record<string, string>): string => (d.room ? `the room ${d.room}` : "a room");

const SENTENCES: Record<AuditAction, (d: Record<string, string>) => string> = {
  "invite.made": (d) => `made an invite link for ${d.email ?? "someone"}`,
  "invite.cancelled": (d) => `cancelled the invite for ${d.email ?? "someone"}`,
  "member.joined": () => "joined the team",
  "member.removed": (d) => `removed ${d.person ?? "a member"} from the team`,
  "member.left": () => "left the team",
  "reset.made": (d) => `made a password reset link for ${d.person ?? "a member"}`,
  "token.created": (d) => `created the agent token ${d.label ?? ""}`.trimEnd(),
  "token.revoked": (d) => `revoked the agent token ${d.label ?? ""}`.trimEnd(),
  "readlink.created": (d) => `created a read link for ${room(d)}`,
  "readlink.revoked": (d) => `revoked a read link for ${room(d)}`,
  "webhook.set": (d) => `set the chat hook for ${room(d)}`,
  "webhook.cleared": (d) => `removed the chat hook from ${room(d)}`,
  "team.exported": () => "downloaded the team's data",
  "plan.set": (d) => `set the plan to ${d.plan ?? "another plan"}`,
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const two = (n: number): string => String(n).padStart(2, "0");

/** "24 Dec, 14:02", in the reader's own time zone. */
export function auditTime(at: string): string {
  const d = new Date(at);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${two(d.getHours())}:${two(d.getMinutes())}`;
}

export function auditSentence(e: AuditLine): string {
  const say = SENTENCES[e.action as AuditAction];
  return `${e.actorName} ${say ? say(e.detail) : e.action}`;
}

export const auditText = (e: AuditLine): string => `${auditTime(e.at)} · ${auditSentence(e)}`;
