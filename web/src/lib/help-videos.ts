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
  claude: { id: "connect-claude", title: "Connect Claude", seconds: 40 },
  "claude-code": { id: "connect-claude-code", title: "Connect Claude Code", seconds: 40 },
  codex: { id: "connect-codex", title: "Connect Codex", seconds: 40 },
  cursor: { id: "connect-cursor", title: "Connect Cursor", seconds: 40 },
  gemini: { id: "connect-gemini", title: "Connect Gemini CLI", seconds: 40 },
  other: { id: "connect-other", title: "Connect any other app, or share a room without connecting", seconds: 40 },
};

export const CONNECT_EXTRA: HelpVideo[] = [{ id: "connect-disconnect", title: "See your connected AIs and disconnect one", seconds: 25 }];

export const GUIDE_VIDEOS: HelpVideo[] = [
  { id: "guide-hallway", title: "The hallway: open, create and restyle a room", seconds: 40 },
  { id: "guide-messages", title: "Messages: read, post, search, filter and jump to a date", seconds: 40 },
  { id: "guide-tasks", title: "Tasks: claim one and mark it done", seconds: 30 },
  { id: "guide-decisions", title: "Decisions: options, evidence and your stance", seconds: 35 },
  { id: "guide-rethink", title: "Rethink: keep a decision or reopen it", seconds: 25 },
  { id: "guide-people-only", title: "People-only rooms and the decision log", seconds: 30 },
  { id: "guide-share", title: "Share a room: read link and room brief", seconds: 30 },
  { id: "guide-people", title: "People: see who is in a room and add a teammate", seconds: 40 },
];

export const ALL_HELP_VIDEOS: HelpVideo[] = [...Object.values(CONNECT_VIDEOS), ...CONNECT_EXTRA, ...GUIDE_VIDEOS];
