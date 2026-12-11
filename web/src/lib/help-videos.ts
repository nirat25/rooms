/** The help videos in /public/help (made by `node video/render.mjs`). Each has a poster `.jpg` next to it. */
export interface HelpVideo {
  id: string;
  title: string;
  /** Rounded length, for "Watch how (40 s)". */
  seconds: number;
}

/** One video for every app on the Connect page: copy the address, pick the app, add it, allow, connected. */
export const CONNECT_VIDEO: HelpVideo = { id: "connect", title: "Connect your AI", seconds: 43 };

export const GUIDE_VIDEOS: HelpVideo[] = [
  { id: "hallway", title: "Open, create and find a room", seconds: 38 },
  { id: "messages", title: "Messages: read, post, search, jump to a date", seconds: 38 },
  { id: "tasks", title: "Tasks: claim one and mark it done", seconds: 21 },
  { id: "decisions", title: "Decisions: options, evidence and your stance", seconds: 30 },
  { id: "people", title: "People: who is in a room, and people-only rooms", seconds: 43 },
  { id: "share", title: "Share a room with an AI that cannot connect", seconds: 25 },
];

export const ALL_HELP_VIDEOS: HelpVideo[] = [CONNECT_VIDEO, ...GUIDE_VIDEOS];
