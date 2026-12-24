import type { Item, Link, Membership, Room, Team } from "./schemas";

/**
 * The team's own data as one JSON file. Every field is picked by name, so a
 * secret added to a record later (a token hash, a settings value) cannot leak
 * into the file by being spread along with it. The caller decides which rooms
 * the reader may open and passes only those.
 */
export interface ExportInput {
  team: Team;
  members: { id: string; name: string; email: string; role: Membership["role"] }[];
  /** People the items name who are no longer in the team. Name only: they have left. */
  formerMembers?: { id: string; name: string }[];
  rooms: { room: Room; items: Item[]; links: Link[] }[];
  /** People-only rooms the reader is not in. They are left out, and the file says how many. */
  roomsLeftOut?: number;
  exportedAt: string;
  exportedBy: { name: string; email: string };
}

/** Every person id that the given records name, at any depth (authors, holders, people who agreed). */
export function personIdsIn(records: unknown): Set<string> {
  const ids = new Set<string>();
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!v || typeof v !== "object") return;
    for (const [k, x] of Object.entries(v)) {
      if (k === "personId" && typeof x === "string") ids.add(x);
      else walk(x);
    }
  };
  walk(records);
  return ids;
}

export function buildTeamExport(input: ExportInput) {
  const { team, members, rooms, exportedAt, exportedBy } = input;
  return {
    format: "rooms-export" as const,
    version: 1 as const,
    exportedAt,
    exportedBy: { name: exportedBy.name, email: exportedBy.email },
    team: { id: team.id, name: team.name, slug: team.slug },
    // Items name people by id, so the id is what joins a member to their work.
    members: members.map((m) => ({ id: m.id, name: m.name, email: m.email, role: m.role })),
    formerMembers: (input.formerMembers ?? []).map((m) => ({ id: m.id, name: m.name })),
    roomsLeftOut: input.roomsLeftOut ?? 0,
    rooms: rooms.map(({ room, items, links }) => ({
      id: room.id,
      name: room.name,
      slug: room.slug,
      archivedAt: room.archivedAt,
      peopleOnly: room.peopleOnly === true,
      items,
      links,
    })),
  };
}
