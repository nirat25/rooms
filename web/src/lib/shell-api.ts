// The shell UI reaches the server side through here.
export type { ViewKey, DiscPerson, HallwayRoom, Hallway, RoomShell } from "@/server/shell-types";
export { loadHallway, loadRoomShell } from "@/server/hallway";
export { createRoomAction, setRoomIdentityAction, setPeopleOnlyAction } from "@/server/actions";
