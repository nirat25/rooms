// Room identity: which line icon and which photo a room gets. Pure and stable: the same name always
// gives the same answer, so nothing needs to be stored until a person changes the choice.
// No imports on purpose, so `node --test` can run this file directly.

export const ROOM_ICON_LABELS = {
  rocket: "Rocket",
  door: "Door",
  coin: "Coin",
  personplus: "New person",
  lock: "Lock",
  chat: "Chat",
  chart: "Chart",
  leaf: "Leaf",
  compass: "Compass",
  box: "Box",
  spark: "Spark",
  globe: "Globe",
  flag: "Flag",
  book: "Book",
  calendar: "Calendar",
  key: "Key",
  shield: "Shield",
  bolt: "Bolt",
  target: "Target",
  lifebuoy: "Lifebuoy",
  palette: "Palette",
  database: "Database",
  mail: "Mail",
  heart: "Heart",
} as const;

export type RoomIconKey = keyof typeof ROOM_ICON_LABELS;

export const ROOM_ICON_KEYS = Object.keys(ROOM_ICON_LABELS) as RoomIconKey[];

/** A room gets its icon from words in its name. First match wins. */
const ICON_RULES: [RegExp, RoomIconKey][] = [
  [/bill|pric|pay|invoice|money|revenue|budget|tax|vat|finance/, "coin"],
  [/hir|recruit|talent|candidate/, "personplus"],
  [/launch|release|ship/, "flag"],
  [/onboard|welcome|sign.?up|first.?run/, "door"],
  [/\blead|private|confidential|board/, "lock"],
  [/support|help|ticket|care/, "lifebuoy"],
  [/brand|design|logo|creative|style/, "palette"],
  [/data|analytic|metric|warehouse|report/, "database"],
  [/legal|security|privacy|risk|compliance/, "shield"],
  [/roadmap|plan|strategy|goal|okr/, "target"],
  [/event|calendar|offsite|schedule/, "calendar"],
  [/doc|handbook|wiki|guide|training/, "book"],
  [/market|campaign|newsletter|growth/, "mail"],
  [/partner|customer|community/, "heart"],
  [/perf|speed|infra|incident/, "bolt"],
];

/** Close relatives of each icon, used to fill the suggestion row. */
const ICON_NEAR: Record<RoomIconKey, RoomIconKey[]> = {
  coin: ["chart", "target", "database", "shield"],
  personplus: ["heart", "book", "calendar", "mail"],
  flag: ["rocket", "target", "bolt", "calendar"],
  door: ["heart", "book", "compass", "key"],
  lock: ["shield", "key", "book", "mail"],
  lifebuoy: ["heart", "chat", "shield", "mail"],
  palette: ["spark", "heart", "book", "globe"],
  database: ["chart", "box", "bolt", "shield"],
  shield: ["lock", "key", "target", "book"],
  target: ["flag", "chart", "compass", "calendar"],
  calendar: ["flag", "target", "mail", "book"],
  book: ["compass", "key", "chat", "calendar"],
  mail: ["chat", "globe", "heart", "spark"],
  heart: ["chat", "spark", "lifebuoy", "leaf"],
  bolt: ["rocket", "chart", "spark", "target"],
  rocket: ["flag", "bolt", "target", "compass"],
  chat: ["mail", "heart", "book", "globe"],
  chart: ["target", "coin", "database", "bolt"],
  leaf: ["heart", "globe", "compass", "spark"],
  compass: ["globe", "target", "book", "leaf"],
  box: ["database", "bolt", "key", "spark"],
  spark: ["palette", "bolt", "heart", "globe"],
  globe: ["compass", "mail", "leaf", "chat"],
  key: ["lock", "shield", "door", "book"],
};

/** Small stable string hash (same recipe as the design draft). */
export function hashName(s: string): number {
  let h = 7;
  for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

const norm = (name: string) => String(name).trim().toLowerCase();

/** The icon a new room gets: a rule match from its name, else a stable pick from the library. */
export function pickRoomIcon(name: string): RoomIconKey {
  const n = norm(name);
  const hit = ICON_RULES.find(([re]) => re.test(n));
  return hit ? hit[1] : ROOM_ICON_KEYS[hashName(n) % ROOM_ICON_KEYS.length];
}

/**
 * About five icons for the change picker, best first: the name's own matches, then their close
 * relatives, then a stable fill. `current` (a person's earlier pick) stays visible at the front
 * if it is not already in the row; picks inside the row do not move.
 */
export function suggestRoomIcons(name: string, current?: string | null): RoomIconKey[] {
  const n = norm(name);
  const hits = ICON_RULES.filter(([re]) => re.test(n)).map(([, k]) => k);
  const first = hits.length ? hits : [pickRoomIcon(n)];
  const out: RoomIconKey[] = [];
  const add = (k: RoomIconKey) => {
    if (!out.includes(k)) out.push(k);
  };
  first.forEach(add);
  first.forEach((k) => ICON_NEAR[k].forEach(add));
  const start = hashName(n) % ROOM_ICON_KEYS.length;
  ROOM_ICON_KEYS.slice(start)
    .concat(ROOM_ICON_KEYS)
    .forEach(add);
  const five = out.slice(0, 5);
  if (current && (current as string) in ROOM_ICON_LABELS && !five.includes(current as RoomIconKey)) {
    return [current as RoomIconKey, ...five.slice(0, 4)];
  }
  return five;
}

export type RoomPlate = {
  id: string;
  label: string;
  /** Public URL of the photo. */
  src: string;
  /** Crop used on ring cards: CSS background-position and background-size. */
  pos: string;
  size: string;
  tone: "light" | "mid" | "dark";
};

const plate = (id: string, label: string, pos: string, size: string, tone: RoomPlate["tone"]): RoomPlate => ({
  id,
  label,
  src: `/rooms/plates/${id}.jpg`,
  pos,
  size,
  tone,
});

/** Twelve distinct photos per floor, light and dark mixed so neighbours differ. */
export const ROOM_PLATES: readonly RoomPlate[] = [
  plate("pro-launch", "Oak studio", "15% 44%", "142% auto", "light"),
  plate("onboarding", "Garden room", "24% 52%", "165% auto", "light"),
  plate("eu-billing", "Sunset olives", "8% 48%", "165% auto", "light"),
  plate("hiring-2", "Monstera", "14% 50%", "168% auto", "light"),
  plate("hiring", "Slatted hall", "50% 62%", "135% auto", "mid"),
  plate("stone", "Stone and sky", "46% 56%", "128% auto", "light"),
  plate("clay", "Clay wall", "50% 62%", "126% auto", "mid"),
  plate("walnut", "Walnut", "50% 66%", "128% auto", "dark"),
  plate("smoked", "Smoked amber", "50% 66%", "126% auto", "dark"),
  plate("espresso", "Espresso", "46% 66%", "126% auto", "dark"),
  plate("charcoal", "Charcoal", "50% 64%", "126% auto", "dark"),
  plate("black", "Black", "36% 62%", "128% auto", "dark"),
];

/** The hallway photo behind the room ring. Not a room photo. */
export const CORRIDOR_PLATE = "/rooms/plates/corridor.jpg";

export const FLOOR_SIZE = ROOM_PLATES.length;

/**
 * Pick a photo for a new room. Stable: the name decides where the search starts. No repeats on a
 * floor: it walks on to the first plate not in `platesInUseOnFloor`. When all twelve are taken
 * (a new floor), photos may repeat and the name's own start plate is used.
 */
export function pickRoomPlate(roomName: string, platesInUseOnFloor: readonly string[] = []): RoomPlate {
  const used = new Set(platesInUseOnFloor);
  const start = hashName(norm(roomName)) % ROOM_PLATES.length;
  for (let i = 0; i < ROOM_PLATES.length; i++) {
    const p = ROOM_PLATES[(start + i) % ROOM_PLATES.length];
    if (!used.has(p.id)) return p;
  }
  return ROOM_PLATES[start];
}
