export type ViewKey = "decisions" | "tasks" | "messages";
export interface DiscPerson { id: string; name: string; initials: string; colorIndex: number /* 1..12, stable per person */ ; ais: Array<{ vendor: string; machine?: string }> }
export interface HallwayRoom {
  id: string; slug: string; name: string;
  icon: string;            // a key of ROOM_ICON_LABELS; stored or auto-picked
  plate: string;           // a ROOM_PLATES src; stored or auto-picked, no repeats on a floor
  floor: number;           // 1-based; 12 rooms per floor in creation order
  peopleOnly: boolean;
  openDecisions: number; openTasks: number;
  waitingOnYou: number;    // open decisions (or reopen requests) where the viewer has set no stance
  latest?: { at: string; who: string; text: string };
  people: DiscPerson[];    // room members, viewer first
  canManage: boolean;      // viewer may change identity, people-only and members
}
export interface Hallway { team: { slug: string; name: string }; viewer: DiscPerson; rooms: HallwayRoom[] }
export interface RoomShell {
  team: { slug: string; name: string };
  room: HallwayRoom;
  viewer: DiscPerson;
  counts: Record<ViewKey, number>;        // all decisions, all tasks, all messages (the log across rooms in a people-only room)
  waiting: Record<ViewKey, number>;       // what waits on the viewer per view
  readLinks: Array<{ id: string; createdAt: string; revokedAt?: string }>;
  addablePeople: Array<{ id: string; name: string }>;
}
