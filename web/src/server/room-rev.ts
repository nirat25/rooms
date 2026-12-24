import { createHash } from "node:crypto";
import { authorizeRoom, decisionLog, isPeopleOnly, type Person, type Store } from "@rooms/core";

/** Weak ETag for a room revision string. */
export function etagFor(rev: string): string {
  return `W/"${rev}"`;
}

/** True when any tag in an `If-None-Match` header matches `rev` or `"*"`. */
export function etagMatches(ifNoneMatch: string | null, rev: string): boolean {
  if (!ifNoneMatch) return false;
  for (const raw of ifNoneMatch.split(",")) {
    const tag = raw.trim();
    if (!tag) continue;
    if (tag === "*") return true;
    const unprefixed = tag.startsWith("W/") ? tag.slice(2).trim() : tag;
    const bare =
      unprefixed.startsWith('"') && unprefixed.endsWith('"') && unprefixed.length >= 2
        ? unprefixed.slice(1, -1)
        : unprefixed;
    if (bare === rev) return true;
  }
  return false;
}

/**
 * Lightweight revision token for a room as seen by `viewer`.
 * Returns `null` when the team/room does not exist or `viewer` cannot read it.
 */
export async function computeRoomRev(
  store: Store,
  teamSlug: string,
  roomSlug: string,
  viewer: Person,
): Promise<string | null> {
  const team = await store.getTeamBySlug(teamSlug);
  if (!team) return null;
  const room = await store.getRoomBySlug(team.id, roomSlug);
  if (!room) return null;
  if (!(await authorizeRoom(store, { type: "person", personId: viewer.id }, room.id, "read")).ok) return null;

  const peopleOnly = isPeopleOnly(room);
  const [events, roomMembers, teamMembers, roomReadLinks, teamAgents, logRes] = await Promise.all([
    store.timeline({ roomId: room.id, order: "desc", limit: 1 }),
    store.listRoomMembers(room.id),
    store.listMemberships({ teamId: team.id }),
    store.listReadLinks(room.id),
    store.listAgents({ teamId: team.id }),
    peopleOnly ? decisionLog(store, { type: "person", personId: viewer.id }) : Promise.resolve(null),
  ]);

  const latestSeq = events[0]?.seq ?? 0;
  const members = roomMembers.map((m) => m.personId).sort();
  const teammates = teamMembers.map((m) => m.personId).sort();
  const readLinks = roomReadLinks.map((l) => `${l.id}:${l.revokedAt ?? ""}`).sort();
  const agents = teamAgents
    .filter((a) => !a.revokedAt)
    .map((a) => `${a.id}:${a.vendor}:${a.machine}`)
    .sort();
  const log =
    logRes && logRes.ok
      ? logRes.value
          .map((e) => `${e.decisionId}:${e.status}:${e.changedAt}:${e.waitingOnYou ? 1 : 0}`)
          .sort()
      : undefined;

  const payload = {
    seq: latestSeq,
    room: [room.name, room.icon ?? "", room.plate ?? "", peopleOnly, room.archivedAt ?? ""],
    members,
    teammates,
    readLinks,
    agents,
    ...(log !== undefined ? { log } : {}),
  };

  const hash = createHash("sha256").update(JSON.stringify(payload)).digest("base64url").slice(0, 16);
  return `r1-${latestSeq}-${hash}`;
}
