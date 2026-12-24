"use server";

import { canManageTeam, isPeopleOnly } from "@rooms/core";
import { loadTeamAccess } from "./access";
import { aboutRoom, audit } from "./audit";
import { hasTeamFeatures } from "./plan";
import { getRoomWebhook, linkedRoom, maskWebhook, postToWebhook, roomUrl, setRoomWebhook, validateWebhookUrl } from "./notify";
import { requestOrigin } from "@/landing/origin";

/** Everything a client may know: the host and the last 4 characters, never the address. */
export interface WebhookState {
  hook: { host: string; last4: string } | null;
  error?: string;
  ok?: string;
}

const NO_ACCESS: WebhookState = { hook: null, error: "You cannot change this room." };

/** A member of the room; or a team owner, except in a people-only room. */
async function access(teamSlug: string, roomSlug: string) {
  const t = await loadTeamAccess(String(teamSlug));
  if (!t) return null;
  const room = await t.store.getRoomBySlug(t.team.id, String(roomSlug));
  if (!room) return null;
  const member = await t.store.isRoomMember(room.id, t.person.id);
  if (!member && (isPeopleOnly(room) || !canManageTeam(t.membership, t.team.id))) return null;
  return { store: t.store, room, person: t.person };
}

const stateOf = (url: string | null): WebhookState => ({ hook: url ? maskWebhook(url) : null });

export async function webhookStatusAction(team: string, room: string): Promise<WebhookState> {
  const a = await access(team, room);
  return a ? stateOf(await getRoomWebhook(a.store, a.room.id)) : NO_ACCESS;
}

// The address travels in FormData: the dev server logs plain action arguments, and it is a secret.
export async function setWebhookAction(team: string, room: string, form: FormData): Promise<WebhookState> {
  const a = await access(team, room);
  if (!a) return NO_ACCESS;
  const current = stateOf(await getRoomWebhook(a.store, a.room.id));
  if (a.room.archivedAt) return { ...current, error: "This room is archived." };
  if (!(await hasTeamFeatures(a.store, a.room.teamId))) return { ...current, error: "The chat hook is part of the Team plan." };
  const url = validateWebhookUrl(String(form.get("url") ?? ""));
  if (!url) return { ...current, error: "Use an https incoming webhook address from Slack, Discord, Microsoft Teams or Google Chat." };
  await setRoomWebhook(a.store, a.room.id, url);
  await audit(a.store, a.room.teamId, a.person, "webhook.set", aboutRoom(a.room.id));
  return { ...stateOf(url), ok: "Saved." };
}

export async function clearWebhookAction(team: string, room: string): Promise<WebhookState> {
  const a = await access(team, room);
  if (!a) return NO_ACCESS;
  await setRoomWebhook(a.store, a.room.id, "");
  await audit(a.store, a.room.teamId, a.person, "webhook.cleared", aboutRoom(a.room.id));
  return { hook: null, ok: "Removed." };
}

export async function testWebhookAction(team: string, room: string): Promise<WebhookState> {
  const a = await access(team, room);
  if (!a) return NO_ACCESS;
  const url = await getRoomWebhook(a.store, a.room.id);
  const linked = await linkedRoom(a.store, a.room.id);
  if (!url || !linked) return { hook: null, error: "Save a webhook address first." };
  if (!(await hasTeamFeatures(a.store, a.room.teamId))) return { ...stateOf(url), error: "The chat hook is part of the Team plan." };
  const origin = process.env.NEXTAUTH_URL?.replace(/\/+$/, "") || (await requestOrigin());
  const sent = await postToWebhook(url, `Test line from Rooms. ${roomUrl(linked, origin)}`);
  return sent ? { ...stateOf(url), ok: "Test line sent." } : { ...stateOf(url), error: "The chat service did not accept it. Check the address." };
}
