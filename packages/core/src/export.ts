import type { Item, Link, Membership, Room, Team } from "./schemas";

/**
 * The team's own data as one JSON file. Every field is picked by name, so a
 * secret added to a record later (a token hash, a settings value) cannot leak
 * into the file by being spread along with it. The caller decides which rooms
 * the reader may open and passes only those.
 */
export interface ExportInput {
  team: Team;
  members: { name: string; email: string; role: Membership["role"] }[];
  rooms: { room: Room; items: Item[]; links: Link[] }[];
  exportedAt: string;
  exportedBy: { name: string; email: string };
}

export function buildTeamExport(input: ExportInput) {
  const { team, members, rooms, exportedAt, exportedBy } = input;
  return {
    format: "rooms-export" as const,
    version: 1 as const,
    exportedAt,
    exportedBy: { name: exportedBy.name, email: exportedBy.email },
    team: { id: team.id, name: team.name, slug: team.slug },
    members: members.map((m) => ({ name: m.name, email: m.email, role: m.role })),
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
