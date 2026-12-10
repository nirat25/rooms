// Pure builders for the hallway and room shell. They take a Store and a person, never a session,
// so tests can run them on the memory store. `hallway.ts` adds the signed-in person.
import {
  canManageTeam,
  decisionLog,
  decisions as decisionRules,
  isPeopleOnly,
  type Agent,
  type DecisionItem,
  type Item,
  type Link,
  type MessageItem,
  type Person,
  type Room,
  type Store,
  type Team,
} from "@rooms/core";
import { FLOOR_SIZE, ROOM_ICON_LABELS, ROOM_PLATES, pickRoomIcon, pickRoomPlate } from "../ui/room-identity";
import type { DiscPerson, Hallway, HallwayRoom, RoomShell } from "./shell-types";

/** Room creation order. Ids sort by creation time, in every store adapter. */
export const inCreationOrder = (rooms: readonly Room[]): Room[] => [...rooms].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

export interface RoomIdentity {
  icon: string;
  plate: string;
  floor: number;
}

/**
 * Icon, plate and floor for every room of a team. 12 rooms per floor in creation order. Stored plates
 * win; auto-picked plates never repeat on a floor. Independent of who is looking.
 */
export function assignIdentities(rooms: readonly Room[]): Map<string, RoomIdentity> {
  const ordered = inCreationOrder(rooms);
  const out = new Map<string, RoomIdentity>();
  for (let start = 0; start < ordered.length; start += FLOOR_SIZE) {
    const floorRooms = ordered.slice(start, start + FLOOR_SIZE);
    const floor = start / FLOOR_SIZE + 1;
    const used = new Set<string>();
    for (const r of floorRooms) {
      const stored = r.plate ? ROOM_PLATES.find((p) => p.src === r.plate) : undefined;
      if (stored) used.add(stored.id);
    }
    for (const r of floorRooms) {
      let plate = r.plate;
      if (!plate) {
        const p = pickRoomPlate(r.name, [...used]);
        used.add(p.id);
        plate = p.src;
      }
      const icon = r.icon && r.icon in ROOM_ICON_LABELS ? r.icon : pickRoomIcon(r.name);
      out.set(r.id, { icon, plate, floor });
    }
  }
  return out;
}

export const initialsOf = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => Array.from(w)[0].toUpperCase())
    .join("");

interface TeamDirectory {
  people: Map<string, Person>;
  /** Person ids in stable team order. */
  order: string[];
  agents: Agent[];
}

async function loadDirectory(store: Store, team: Team): Promise<TeamDirectory> {
  const memberships = await store.listMemberships({ teamId: team.id });
  const order = memberships.map((m) => m.personId).sort();
  const people = new Map<string, Person>();
  for (const id of order) {
    const p = await store.getPerson(id);
    if (p) people.set(id, p);
  }
  const agents = (await store.listAgents({ teamId: team.id })).filter((a) => !a.revokedAt);
  return { people, order, agents };
}

function disc(dir: TeamDirectory, p: Person): DiscPerson {
  const idx = Math.max(0, dir.order.indexOf(p.id));
  return {
    id: p.id,
    name: p.name,
    initials: initialsOf(p.name),
    colorIndex: (idx % 12) + 1,
    ais: dir.agents.filter((a) => a.personId === p.id).map((a) => ({ vendor: a.vendor, machine: a.machine })),
  };
}

const isOpenDecision = (i: Item): i is DecisionItem => i.kind === "decision" && (i.status === "open" || i.status === "reopened");

export const waitingDecisions = (items: readonly Item[], personId: string): number =>
  items.filter((i) => isOpenDecision(i) && !i.agreement.some((a) => a.personId === personId)).length;

/** Challenged decisions where the person is a room member and has not answered (and did not raise the challenge). */
export const waitingReopen = (items: readonly Item[], links: readonly Link[], memberIds: readonly string[], personId: string): number =>
  items.filter((i) => {
    if (i.kind !== "decision") return false;
    const req = decisionRules.reopenRequest(i, links, memberIds);
    return !!req && req.open && req.waitingOn.includes(personId);
  }).length;

/** Messages addressed to the person that the person has not answered. Never about anyone else's activity. */
const waitingMessages = (items: readonly Item[], personId: string): number => {
  const answered = new Set(
    items.filter((i): i is MessageItem => i.kind === "message" && i.author.personId === personId && !!i.parentId).map((m) => m.parentId),
  );
  return items.filter((i) => i.kind === "message" && i.to?.personId === personId && !answered.has(i.id)).length;
};

/** Tasks the person claimed and has not finished. */
const waitingTasks = (items: readonly Item[], personId: string): number =>
  items.filter((i) => i.kind === "task" && i.status === "claimed" && i.claim?.by.personId === personId).length;

const clip = (s: string, n = 140) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

function latestOf(items: readonly Item[], dir: TeamDirectory): HallwayRoom["latest"] {
  let best: Item | undefined;
  for (const i of items) if (!best || i.updatedAt > best.updatedAt) best = i;
  if (!best) return undefined;
  const text = best.kind === "message" || best.kind === "evidence" ? best.body : best.kind === "check" ? best.condition : best.title;
  return { at: best.updatedAt, who: dir.people.get(best.author.personId)?.name ?? "Someone", text: clip(text) };
}

interface Ctx {
  store: Store;
  team: Team;
  viewer: Person;
  dir: TeamDirectory;
  canManage: boolean;
  identities: Map<string, RoomIdentity>;
}

async function makeRoom(c: Ctx, room: Room, items: Item[]): Promise<HallwayRoom> {
  const id = c.identities.get(room.id)!;
  const memberIds = new Set((await c.store.listRoomMembers(room.id)).map((m) => m.personId));
  const people = c.dir.order
    .filter((pid) => memberIds.has(pid) && c.dir.people.has(pid))
    .map((pid) => disc(c.dir, c.dir.people.get(pid)!))
    .sort((a, b) => (a.id === c.viewer.id ? -1 : b.id === c.viewer.id ? 1 : 0));
  return {
    id: room.id,
    slug: room.slug,
    name: room.name,
    icon: id.icon,
    plate: id.plate,
    floor: id.floor,
    peopleOnly: isPeopleOnly(room),
    openDecisions: items.filter(isOpenDecision).length,
    openTasks: items.filter((i) => i.kind === "task" && i.status !== "done").length,
    waitingOnYou: waitingDecisions(items, c.viewer.id) + waitingReopen(items, await c.store.listLinks(room.id), [...memberIds], c.viewer.id),
    latest: latestOf(items, c.dir),
    people,
    canManage: c.canManage,
  };
}

async function makeCtx(store: Store, team: Team, viewer: Person): Promise<Ctx | null> {
  const membership = await store.getMembership(team.id, viewer.id);
  if (!membership) return null;
  const dir = await loadDirectory(store, team);
  const identities = assignIdentities(await store.listRooms(team.id));
  return { store, team, viewer, dir, canManage: canManageTeam(membership, team.id), identities };
}

/** Rooms of the team the person is a member of. Null when the team is missing or the person is not in it. */
export async function buildHallway(store: Store, teamSlug: string, viewer: Person): Promise<Hallway | null> {
  const team = await store.getTeamBySlug(teamSlug);
  if (!team) return null;
  const c = await makeCtx(store, team, viewer);
  if (!c) return null;
  const rooms: HallwayRoom[] = [];
  for (const room of inCreationOrder(await store.listRooms(team.id))) {
    if (room.archivedAt || !(await store.isRoomMember(room.id, viewer.id))) continue;
    rooms.push(await makeRoom(c, room, await store.listItems(room.id)));
  }
  return { team: { slug: team.slug, name: team.name }, viewer: disc(c.dir, viewer), rooms };
}

export async function buildRoomShell(store: Store, teamSlug: string, roomSlug: string, viewer: Person): Promise<RoomShell | null> {
  const team = await store.getTeamBySlug(teamSlug);
  if (!team) return null;
  const c = await makeCtx(store, team, viewer);
  if (!c) return null;
  const room = await store.getRoomBySlug(team.id, roomSlug);
  if (!room || !(await store.isRoomMember(room.id, viewer.id))) return null;
  const items = await store.listItems(room.id);
  const hall = await makeRoom(c, room, items);
  const memberIds = new Set(hall.people.map((p) => p.id));
  // Each tab shows the total of what its view lists. A people-only room lists the decision log across rooms.
  let decisionTotal = items.filter((i) => i.kind === "decision").length;
  if (hall.peopleOnly) {
    const log = await decisionLog(store, { type: "person", personId: viewer.id });
    decisionTotal = log.ok ? log.value.length : 0;
  }
  return {
    team: { slug: team.slug, name: team.name },
    room: hall,
    viewer: disc(c.dir, viewer),
    counts: {
      decisions: decisionTotal,
      tasks: items.filter((i) => i.kind === "task").length,
      messages: items.filter((i) => i.kind === "message").length,
    },
    waiting: {
      decisions: hall.waitingOnYou,
      tasks: waitingTasks(items, viewer.id),
      messages: waitingMessages(items, viewer.id),
    },
    readLinks: (await store.listReadLinks(room.id)).map((l) => ({
      id: l.id,
      createdAt: l.createdAt,
      ...(l.revokedAt ? { revokedAt: l.revokedAt } : {}),
    })),
    addablePeople: c.dir.order
      .filter((pid) => c.dir.people.has(pid) && !memberIds.has(pid))
      .map((pid) => ({ id: pid, name: c.dir.people.get(pid)!.name })),
  };
}
