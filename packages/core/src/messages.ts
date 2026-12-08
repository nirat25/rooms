/**
 * Messages (R2-T4): direct to a person or an agent, or threaded on any item
 * through `parentId`. There is no read state anywhere (tenet 3).
 */
import type { Item, MessageItem } from "./schemas";

/** The item a message thread hangs from: follow parentId to the top. */
export function threadRoot(itemsById: ReadonlyMap<string, Item>, item: Item): Item {
  const seen = new Set<string>([item.id]);
  let cur: Item = item;
  while (cur.kind === "message" && cur.parentId) {
    const parent = itemsById.get(cur.parentId);
    if (!parent || seen.has(parent.id)) break;
    seen.add(parent.id);
    cur = parent;
  }
  return cur;
}

/** All messages below `rootId`, oldest first. */
export function threadOf(items: readonly Item[], rootId: string): MessageItem[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  return items
    .filter((i): i is MessageItem => i.kind === "message" && i.id !== rootId && threadRoot(byId, i).id === rootId)
    .sort(byTime);
}

/**
 * Inbox for a person: messages addressed to them or to any of their agents,
 * plus messages by others in threads they started (the thread root is an item
 * they wrote). Their own messages are never in their inbox. Oldest first.
 */
export function inboxFor(
  items: readonly Item[],
  who: { personId: string; agentIds: readonly string[] },
): MessageItem[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const agentIds = new Set(who.agentIds);
  return items
    .filter((i): i is MessageItem => {
      if (i.kind !== "message") return false;
      // Addressed to one of my AIs: counts even when another of my own AIs sent it
      // (a hand-off between my tools), but not when an AI messages itself.
      if (i.to?.agentId && agentIds.has(i.to.agentId)) return i.author.agentId !== i.to.agentId;
      if (i.author.personId === who.personId) return false;
      if (i.to?.personId === who.personId) return true;
      if (i.parentId) {
        const root = threadRoot(byId, i);
        return root.id !== i.id && root.author.personId === who.personId;
      }
      return false;
    })
    .sort(byTime);
}

export function byTime(a: { createdAt: string; id: string }, b: { createdAt: string; id: string }): number {
  return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
