import { newId, type Store } from "@rooms/core";
import type { AuditAction } from "@/lib/audit-line";

/**
 * Adds one line to a team's admin log. Call it after the action has succeeded. It never throws: a log
 * that cannot be written must not undo or hide the action. `detail` never holds a secret (no token,
 * link, webhook address or password). Reading and viewing are never logged.
 */
export async function audit(
  store: Store,
  teamId: string,
  actor: { id: string; name: string } | string,
  action: AuditAction,
  detail: Record<string, string> = {},
): Promise<void> {
  try {
    const who = typeof actor === "string" ? await store.getPerson(actor) : actor;
    await store.appendAudit({
      id: newId("aud"),
      teamId,
      at: new Date().toISOString(),
      actorId: who?.id ?? String(actor),
      actorName: who?.name ?? "Someone",
      action,
      detail,
    });
  } catch (e) {
    console.error("admin log: could not record", action, e);
  }
}

/** The detail naming the person an action was about. Never throws, like `audit`. */
export async function aboutPerson(store: Store, personId: string): Promise<Record<string, string>> {
  try {
    const p = await store.getPerson(personId);
    return p ? { person: `${p.name} (${p.email})` } : {};
  } catch (e) {
    console.error("admin log: could not read the person", e);
    return {};
  }
}
