/** The help videos in /public/help (made by `node video/render.mjs`). Each has a poster `.jpg` next to it. */
export interface HelpVideo {
  id: string;
  title: string;
  /** Rounded length, for "Watch how (40 s)". */
  seconds: number;
}

/** One per app on the Connect page, keyed by vendor. */
export const CONNECT_VIDEOS: Record<string, HelpVideo> = {
  chatgpt: { id: "connect-chatgpt", title: "Connect ChatGPT", seconds: 40 },
  claude: { id: "connect-claude", title: "Connect Claude", seconds: 35 },
  "claude-code": { id: "connect-claude-code", title: "Connect Claude Code", seconds: 35 },
  codex: { id: "connect-codex", title: "Connect Codex", seconds: 35 },
  cursor: { id: "connect-cursor", title: "Connect Cursor", seconds: 35 },
  gemini: { id: "connect-gemini", title: "Connect Gemini CLI", seconds: 35 },
  other: { id: "connect-other", title: "Connect any other app, or share a room without connecting", seconds: 55 },
};

export const CONNECT_EXTRA: HelpVideo[] = [{ id: "connect-disconnect", title: "See your connected AIs and disconnect one", seconds: 15 }];

export const GUIDE_VIDEOS: HelpVideo[] = [
  { id: "guide-hallway", title: "The hallway: open, create and restyle a room", seconds: 50 },
  { id: "guide-messages", title: "Messages: read, post, search, filter and jump to a date", seconds: 45 },
  { id: "guide-tasks", title: "Tasks: claim one and mark it done", seconds: 25 },
  { id: "guide-decisions", title: "Decisions: options, evidence and your stance", seconds: 25 },
  { id: "guide-rethink", title: "Rethink: keep a decision or reopen it", seconds: 20 },
  { id: "guide-people-only", title: "People-only rooms and the decision log", seconds: 20 },
  { id: "guide-share", title: "Share a room: read link and room brief", seconds: 25 },
  { id: "guide-people", title: "People: see who is in a room and add a teammate", seconds: 35 },
];

export const ALL_HELP_VIDEOS: HelpVideo[] = [...Object.values(CONNECT_VIDEOS), ...CONNECT_EXTRA, ...GUIDE_VIDEOS];
