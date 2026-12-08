/**
 * Impact query (R2-T8). "If this item changes or reopens, what depends on it?"
 *
 * Link direction: `from --kind--> to` reads "from <kind> to", for example
 * "T-3 implements D-1".
 *
 *   impact   things downstream of the item: incoming implements / derived_from /
 *            checks, and outgoing blocks. Followed transitively up to maxDepth.
 *   basis    what the item stands on (direct only): incoming supports, and the
 *            targets of its own outgoing implements / derived_from / checks.
 *   related  everything else touching it: about, contradicts, supersedes,
 *            and incoming blocks.
 *
 * Only items and links of the item's own room are considered. Cycles are safe.
 */
import type { Item, Link } from "./schemas";

export interface ImpactEntry {
  item: Item;
  /** 1 = directly linked. */
  depth: number;
  /** The link that reached this item. */
  via: Link;
}

export interface ImpactResult {
  root: Item;
  impact: ImpactEntry[];
  basis: ImpactEntry[];
  related: ImpactEntry[];
}

const DOWNSTREAM_INCOMING = new Set(["implements", "derived_from", "checks"]);
const RELATED_EITHER = new Set(["about", "contradicts", "supersedes"]);

export interface ImpactOptions {
  /** Max hops for `impact`. Default 3. */
  maxDepth?: number;
}

export function impactOf(
  data: { items: readonly Item[]; links: readonly Link[] },
  itemId: string,
  opts: ImpactOptions = {},
): ImpactResult | null {
  const maxDepth = opts.maxDepth ?? 3;
  const byId = new Map(data.items.map((i) => [i.id, i]));
  const root = byId.get(itemId);
  if (!root) return null;

  const links = data.links.filter((l) => l.roomId === root.roomId);
  const inRoom = (id: string): Item | undefined => {
    const it = byId.get(id);
    return it && it.roomId === root.roomId ? it : undefined;
  };

  // Downstream neighbours of one item.
  const downstream = (id: string): Array<{ item: Item; via: Link }> => {
    const out: Array<{ item: Item; via: Link }> = [];
    for (const l of links) {
      if (l.toId === id && DOWNSTREAM_INCOMING.has(l.kind)) push(out, inRoom(l.fromId), l);
      else if (l.fromId === id && l.kind === "blocks") push(out, inRoom(l.toId), l);
    }
    return out;
  };

  const impact: ImpactEntry[] = [];
  const seen = new Set<string>([root.id]);
  let frontier = [root.id];
  for (let depth = 1; depth <= maxDepth && frontier.length > 0; depth++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const { item, via } of downstream(id)) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        impact.push({ item, depth, via });
        next.push(item.id);
      }
    }
    frontier = next;
  }

  const basis: ImpactEntry[] = [];
  const related: ImpactEntry[] = [];
  const direct = new Set(impact.filter((e) => e.depth === 1).map((e) => e.item.id));
  const basisSeen = new Set<string>();
  const relatedSeen = new Set<string>();
  for (const l of links) {
    if (l.toId !== root.id && l.fromId !== root.id) continue;
    const otherId = l.fromId === root.id ? l.toId : l.fromId;
    const other = inRoom(otherId);
    if (!other) continue;
    const entry: ImpactEntry = { item: other, depth: 1, via: l };
    if (l.kind === "supports" && l.toId === root.id) {
      if (!basisSeen.has(other.id)) (basisSeen.add(other.id), basis.push(entry));
    } else if (DOWNSTREAM_INCOMING.has(l.kind) && l.fromId === root.id) {
      if (!basisSeen.has(other.id)) (basisSeen.add(other.id), basis.push(entry));
    } else if (RELATED_EITHER.has(l.kind) || (l.kind === "blocks" && l.toId === root.id) || (l.kind === "supports" && l.fromId === root.id)) {
      if (!relatedSeen.has(other.id) && !direct.has(other.id)) (relatedSeen.add(other.id), related.push(entry));
    }
  }

  const order = (a: ImpactEntry, b: ImpactEntry) =>
    a.depth - b.depth || (a.item.createdAt < b.item.createdAt ? -1 : a.item.createdAt > b.item.createdAt ? 1 : a.item.id < b.item.id ? -1 : 1);
  return { root, impact: impact.sort(order), basis: basis.sort(order), related: related.sort(order) };
}

function push(out: Array<{ item: Item; via: Link }>, item: Item | undefined, via: Link): void {
  if (item) out.push({ item, via });
}
