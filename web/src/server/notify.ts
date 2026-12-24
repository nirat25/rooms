/**
 * A room posts to one team chat channel through an incoming webhook.
 * The webhook address is a secret: it lives only in the settings store, and is
 * never logged, exported or sent to a client.
 */
import { after } from "next/server";
import { itemRef, type DecisionItem, type Event, type Item, type Store, type TaskItem } from "@rooms/core";
import { requestOrigin } from "@/landing/origin";
import { hasTeamFeatures } from "./plan";

const hookKey = (roomId: string) => `room_webhook:${roomId}`;
/** Ids of the rooms with a webhook, so the daily note can find them. */
const INDEX_KEY = "room_webhooks";

const DISCORD_HOSTS = ["discord.com", "discordapp.com"];

/** The normalised address when it is an allowed incoming webhook, else null. */
export function validateWebhookUrl(raw: string): string | null {
  if (raw.length > 2000) return null;
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  // The URL parser drops an explicit :443, so any port left is another one.
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  const host = u.hostname;
  const extra = (process.env.ROOMS_WEBHOOK_HOSTS ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  const allowed =
    host === "hooks.slack.com" ||
    host === "chat.googleapis.com" ||
    host.endsWith(".webhook.office.com") ||
    (DISCORD_HOSTS.includes(host) && u.pathname.startsWith("/api/webhooks/")) ||
    extra.includes(host);
  return allowed ? u.href : null;
}

/** What a client may see of a stored webhook. */
export const maskWebhook = (url: string) => ({ host: new URL(url).hostname, last4: url.slice(-4) });

export async function getRoomWebhook(store: Store, roomId: string): Promise<string | null> {
  return (await store.getSetting(hookKey(roomId))) || null;
}

/**
 * The address to post to, or null. With plans on, a hook saved while the team was on the Team plan
 * stays saved after a downgrade but stops posting.
 */
export async function postingWebhook(store: Store, roomId: string): Promise<string | null> {
  const url = await getRoomWebhook(store, roomId);
  if (!url) return null;
  const room = await store.getRoom(roomId);
  return room && (await hasTeamFeatures(store, room.teamId)) ? url : null;
}

export async function listWebhookRooms(store: Store): Promise<string[]> {
  try {
    const ids: unknown = JSON.parse((await store.getSetting(INDEX_KEY)) || "[]");
    return Array.isArray(ids) ? ids.filter((i): i is string => typeof i === "string") : [];
  } catch {
    return [];
  }
}

/** Set (a validated address) or clear (empty string) a room's webhook, and keep the index in step. */
export async function setRoomWebhook(store: Store, roomId: string, url: string): Promise<void> {
  await store.setSetting(hookKey(roomId), url);
  const rest = (await listWebhookRooms(store)).filter((id) => id !== roomId);
  await store.setSetting(INDEX_KEY, JSON.stringify(url ? [...rest, roomId] : rest));
}

/** Post one message. Never throws. Logs the host and status only, never the address. */
export async function postToWebhook(url: string, text: string): Promise<boolean> {
  const target = validateWebhookUrl(url);
  if (!target) return false;
  const host = new URL(target).hostname;
  try {
    const res = await fetch(target, {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
      headers: { "content-type": "application/json" },
      // Discord pings @everyone from plain text unless mentions are switched off.
      body: JSON.stringify(DISCORD_HOSTS.includes(host) ? { content: text.slice(0, 2000), allowed_mentions: { parse: [] } } : { text }),
    });
    if (!res.ok) console.warn(`Webhook post to ${host} failed: status ${res.status}`);
    return res.ok;
  } catch {
    console.warn(`Webhook post to ${host} failed: no response`);
    return false;
  }
}

/** Titles and names are written by people and AIs: one line, and no chat mention or link syntax. */
const clean = (s: string) => s.replace(/\s+/g, " ").replace(/</g, "‹").replace(/>/g, "›").trim();

export interface LinkedRoom {
  name: string;
  slug: string;
  teamSlug: string;
}

export const roomUrl = (room: LinkedRoom, origin: string) => `${origin}/t/${room.teamSlug}/r/${room.slug}`;

const chosenTitle = (d: DecisionItem) => d.options.find((o) => o.id === d.chosenOptionId)?.title;

/** The line for a "decision.decided" or "decision.reopened" event; null for anything else. */
export function decisionLine(
  event: Pick<Event, "type" | "payload">,
  room: LinkedRoom,
  origin: string,
  author: string,
): string | null {
  if (event.type !== "decision.decided" && event.type !== "decision.reopened") return null;
  const d = event.payload.items.find((i): i is DecisionItem => i.kind === "decision");
  if (!d) return null;
  const chosen = event.type === "decision.decided" ? chosenTitle(d) : undefined;
  const verb = event.type === "decision.decided" ? "decided" : "reopened";
  return `${itemRef(d)} ${verb}: "${clean(d.title)}"${chosen ? ` → ${clean(chosen)}` : ""}. By ${clean(author)} in ${clean(room.name)}. ${roomUrl(room, origin)}`;
}

export async function linkedRoom(store: Store, roomId: string): Promise<LinkedRoom | null> {
  const room = await store.getRoom(roomId);
  const team = room && (await store.getTeam(room.teamId));
  return room && team ? { name: room.name, slug: room.slug, teamSlug: team.slug } : null;
}

/** The address people use for this instance. */
async function appOrigin(): Promise<string> {
  const configured = process.env.NEXTAUTH_URL?.replace(/\/+$/, "");
  return configured || (await requestOrigin());
}

async function notifyDecision(store: Store, event: Event): Promise<void> {
  try {
    const url = await postingWebhook(store, event.roomId);
    if (!url) return;
    const room = await linkedRoom(store, event.roomId);
    if (!room) return;
    const person = await store.getPerson(event.author.personId);
    const line = decisionLine(event, room, await appOrigin(), person?.name ?? "someone");
    if (line) await postToWebhook(url, line);
  } catch {
    console.warn("Webhook notify failed.");
  }
}

/**
 * Make a store post to the room's chat when a decision is decided or reopened.
 * Patches `commit` on the store object itself, once; the commit result is never changed.
 */
export function withNotifications(store: Store): Store {
  const commit = store.commit.bind(store);
  store.commit = async (c) => {
    const result = await commit(c);
    if (result.ok && (result.value.type === "decision.decided" || result.value.type === "decision.reopened")) {
      const event = result.value;
      try {
        after(() => notifyDecision(store, event));
      } catch {
        // Outside a request (a script or a test) there is no response to wait for: skip the post.
      }
    }
    return result;
  };
  return store;
}

const NAMED = 3;

function noteLine<T extends Item>(label: string, items: T[], name: (i: T) => string): string[] {
  if (!items.length) return [];
  const more = items.length > NAMED ? `, +${items.length - NAMED} more` : "";
  return [`${label} (${items.length}): ${items.slice(0, NAMED).map(name).join(", ")}${more}`];
}

/** The daily note for a room, at most 8 lines; null when nothing changed since `since`. */
export async function dailyNote(store: Store, roomId: string, since: string, origin: string): Promise<string | null> {
  const room = await linkedRoom(store, roomId);
  if (!room) return null;
  const items = await store.listItems(roomId, { kinds: ["decision", "task"] });
  const decisions = items.filter((i): i is DecisionItem => i.kind === "decision");
  const tasks = items.filter((i): i is TaskItem => i.kind === "task");

  const decided = decisions.filter((d) => d.status === "decided" && d.decidedAt! >= since);
  const finished = tasks.filter((t) => t.status === "done" && t.doneAt! >= since);
  const opened = tasks.filter((t) => t.createdAt >= since);
  if (!decided.length && !finished.length && !opened.length) return null;

  const named = (i: DecisionItem | TaskItem) => `${itemRef(i)} "${clean(i.title)}"`;
  return [
    `Today in ${clean(room.name)}: ${roomUrl(room, origin)}`,
    ...noteLine("Decided", decided, (d) => {
      const chosen = chosenTitle(d);
      return chosen ? `${named(d)} → ${clean(chosen)}` : named(d);
    }),
    ...noteLine("Still open", decisions.filter((d) => d.status !== "decided"), named),
    ...noteLine("Tasks finished", finished, named),
    ...noteLine("Tasks opened", opened, named),
  ].join("\n");
}
