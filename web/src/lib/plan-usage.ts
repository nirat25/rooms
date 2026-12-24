/** What the team menu shows about a team's plan. Plain data, safe for the browser. */
export interface PlanUsage {
  id: "free" | "team";
  name: string;
  people: number;
  peopleLimit: number;
  /** Rooms that are not archived. */
  rooms: number;
  /** null: no limit. */
  roomLimit: number | null;
}

export function usageLine(u: PlanUsage): string {
  const rooms = u.roomLimit === null ? `${u.rooms} ${u.rooms === 1 ? "room" : "rooms"}` : `${u.rooms} of ${u.roomLimit} rooms`;
  return `${u.name} plan · ${u.people} of ${u.peopleLimit} people · ${rooms}`;
}
