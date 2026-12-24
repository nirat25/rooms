"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import {
  VENDORS,
  canManageTeam,
  canMintAgentToken,
  createAgent,
  errorText,
  generateToken,
  inEmailList,
  isStoreError,
  issueReadLink,
  newId,
  revokeAgent,
  revokeReadLink,
  setPeopleOnly,
  sha256Hex,
  validatePerson,
  validateRoom,
  validateTeam,
} from "@rooms/core";
import { slugify } from "@/lib/slug";
import { isVendor, mcpUrl } from "@/lib/mcp-config";
import { requestOrigin } from "@/landing/origin";
import { ROOM_ICON_KEYS, ROOM_PLATES } from "@/ui/room-identity";
import { TOO_MANY_TRIES } from "@/lib/rate-limit-message";
import { hashPassword } from "./auth/password";
import { limitByAddress } from "./rate-limit";
import * as view from "./view-commands";
import { aboutRoom, audit } from "./audit";
import { acceptInvite, matchInvite } from "./invites";
import { inviteLimitProblem, joinLimitProblem, roomLimitProblem } from "./plan-limits";
import { loadRoomAccess, loadTeamAccess, requirePerson } from "./access";
import { assignIdentities, inCreationOrder } from "./hallway-build";
import { getStore } from "./store";

export interface FormState {
  error?: string;
  ok?: string;
  /** Shown once, only in the response to the create call. */
  token?: { value: string; vendor: string; machine: string; url: string };
  /** The full read-link address. Shown once, only in the response to the create call. */
  readLinkUrl?: string;
}

const isUnique = (e: unknown): boolean => isStoreError(e, "unique");

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

function parseEmailList(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[\s,;]+/)) {
    const email = part.trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    out.push(email);
  }
  return out;
}

function isBasicEmail(email: string): boolean {
  return validatePerson({ id: "per_check", email, name: "Check" }).ok;
}

/** Emails allowed to sign up. Null means sign-up is open. */
function allowedEmails(): string[] | null {
  const raw = process.env.ROOMS_ALLOWED_EMAILS;
  if (!raw || !raw.trim()) return null;
  return raw.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}

/**
 * Site admins may change site-wide settings. With the env unset there are none.
 * Email addresses are not verified, so this is only checked for a signed-in account, never at sign-up.
 */
const isSiteAdmin = (email: string): boolean => inEmailList(process.env.ROOMS_ADMIN_EMAILS, email);

// ---------- accounts ----------

export async function signUpAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const name = text(fd, "name");
  const email = text(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!name) return { error: "Enter your name." };
  if (!email) return { error: "Enter your email address." };
  if (password.length < 12) return { error: "Use a password of at least 12 characters." };
  if (password.length > 512) return { error: "That password is too long (max 512 characters)." };
  const person = validatePerson({ id: newId("per"), email, name });
  if (!person.ok) return { error: errorText(person).replace(/^person\./, "") };
  if (!(await limitByAddress("signUp", await headers()))) return { error: TOO_MANY_TRIES };
  const store = await getStore();
  // An invite counts only with its link secret AND the email it was made for.
  const pendingInvites = await store.listTeamInvites({ email });
  const secret = text(fd, "invite");
  const invite = await matchInvite(pendingInvites, secret);
  // A link that was sent but does not fit must not turn into an ordinary sign-up.
  if (secret && !invite) return { error: "This invite link does not match this email address." };
  const full = invite ? await joinLimitProblem(store, invite.teamId) : null;
  if (full) return { error: full };
  if (!invite) {
    // Without its link an invite changes nothing: the answer must not show that an address was invited,
    // and inviting an address must not be a way to stop it signing up.
    const allowed = allowedEmails();
    if (allowed && !allowed.includes(email)) return { error: "Sign-up is not open to this email address." };
    const inviteOnly = (await store.getSetting("signup_invite_only")) === "1";
    if (inviteOnly) return { error: "Sign-up is invite-only. Ask a team owner to invite you." };
  }
  // Hashed first: a failure here must not leave an email that is taken but cannot sign in.
  const passwordHash = hashPassword(password);
  try {
    await store.putPerson(person.value);
  } catch (e) {
    if (isUnique(e)) return { error: "An account with this email already exists. Sign in instead." };
    throw e;
  }
  await store.setPasswordHash(person.value.id, passwordHash);
  if (invite) await acceptInvite(store, invite, person.value.id);
  return { ok: "Account created." };
}

// ---------- teams ----------

export async function createTeamAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const person = await requirePerson();
  const name = text(fd, "name");
  if (!name) return { error: "Enter a team name." };
  const base = slugify(name);
  if (!base) return { error: "Use at least one letter or digit in the team name." };
  const store = await getStore();
  for (let attempt = 0; attempt < 5; attempt++) {
    const slug = attempt === 0 ? base : `${base.slice(0, 58)}-${newId().slice(-4)}`;
    const team = validateTeam({ id: newId("tem"), name, slug });
    if (!team.ok) return { error: errorText(team).replace(/^team\./, "") };
    try {
      await store.putTeam(team.value);
    } catch (e) {
      if (isUnique(e)) continue;
      throw e;
    }
    await store.putMembership({ teamId: team.value.id, personId: person.id, role: "owner" });
    redirect(`/t/${team.value.slug}`);
  }
  return { error: "Could not find a free address for that team name. Try another name." };
}

export interface AddPeopleState extends FormState {
  /** Invite links for people not yet in the team. Shown once, only in the response to the create call. */
  invites?: { email: string; url: string }[];
}

export async function addTeamMemberAction(_prev: AddPeopleState, fd: FormData): Promise<AddPeopleState> {
  const t = await loadTeamAccess(text(fd, "team"));
  if (!t) notFound();
  if (!canManageTeam(t.membership, t.team.id)) return { error: "Only a team owner can add people." };
  const emails = parseEmailList(text(fd, "email"));
  if (emails.length === 0) return { error: "Enter at least one email address." };
  const bad = emails.find((e) => !isBasicEmail(e));
  if (bad) return { error: `Not a valid email address: ${bad}.` };
  const full = await inviteLimitProblem(t.store, t.team.id, emails);
  if (full) return { error: full };

  const requestedRooms = [...new Set(fd.getAll("roomId").map((v) => String(v).trim()).filter(Boolean))];
  const validRoomIds: string[] = [];
  for (const roomId of requestedRooms) {
    const room = await t.store.getRoom(roomId);
    if (!room || room.teamId !== t.team.id || room.archivedAt) continue;
    // Owners can only add people to rooms they are in themselves.
    if (await t.store.isRoomMember(room.id, t.person.id)) validRoomIds.push(room.id);
  }

  const origin = await requestOrigin();
  const alreadyMember: string[] = [];
  const invites: { email: string; url: string }[] = [];
  let roomsUpdated = 0;

  for (const email of emails) {
    const target = await t.store.getPersonByEmail(email);
    if (target && (await t.store.getMembership(t.team.id, target.id))) {
      alreadyMember.push(`${target.name} (${target.email})`);
      for (const roomId of validRoomIds) {
        if (!(await t.store.isRoomMember(roomId, target.id))) {
          await t.store.addRoomMember({ roomId, personId: target.id });
          roomsUpdated++;
        }
      }
      // An invite left over from before they joined has nothing left to do.
      await t.store.deleteTeamInvite(t.team.id, email);
    } else {
      // Email addresses are not verified, so typing one never puts an account into the team:
      // it only makes a link, the same way whether or not an account exists.
      // Inviting again makes a new link (the old one stops working) and keeps the rooms already picked.
      const [earlier] = await t.store.listTeamInvites({ teamId: t.team.id, email });
      const secret = generateToken("");
      await t.store.putTeamInvite({
        id: newId("inv"),
        teamId: t.team.id,
        email,
        roomIds: [...new Set([...(earlier?.roomIds ?? []), ...validRoomIds])],
        invitedByPersonId: t.person.id,
        createdAt: new Date().toISOString(),
        tokenHash: await sha256Hex(secret),
      });
      invites.push({ email, url: `${origin}/invite?token=${secret}` });
      await audit(t.store, t.team.id, t.person, "invite.made", { email });
    }
  }

  revalidatePath(`/t/${t.team.slug}`, "layout");

  if (emails.length === 1 && alreadyMember.length === 1 && roomsUpdated === 0) {
    return { error: `${alreadyMember[0]} is already in this team.` };
  }
  if (emails.length === 1 && invites.length === 1) {
    return { ok: `Link made for ${invites[0].email}. Send it to them.`, invites };
  }

  const parts: string[] = [];
  if (roomsUpdated > 0) parts.push(`Rooms updated for ${alreadyMember.join(", ")}`);
  if (invites.length > 0) parts.push(`${invites.length} ${invites.length === 1 ? "link" : "links"} made, send each person theirs`);
  if (parts.length === 0) return { error: "Everyone listed is already in this team." };
  return { ok: `${parts.join(". ")}.`, invites };
}

export async function cancelTeamInviteAction(fd: FormData): Promise<void> {
  const t = await loadTeamAccess(text(fd, "team"));
  if (!t) notFound();
  if (!canManageTeam(t.membership, t.team.id)) notFound();
  const email = text(fd, "email").toLowerCase();
  if (!email) return;
  await t.store.deleteTeamInvite(t.team.id, email);
  await audit(t.store, t.team.id, t.person, "invite.cancelled", { email });
  revalidatePath(`/t/${t.team.slug}`);
}

export async function setInviteOnlyAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const t = await loadTeamAccess(text(fd, "team"));
  if (!t) notFound();
  // Sign-up is a site-wide switch: owning a team is not enough.
  if (!isSiteAdmin(t.person.email)) notFound();
  const on = text(fd, "value") === "on";
  await t.store.setSetting("signup_invite_only", on ? "1" : "0");
  revalidatePath(`/t/${t.team.slug}`);
  return { ok: on ? "Sign-up is now invite-only." : "Sign-up is open." };
}

// ---------- rooms ----------

export async function createRoomAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const t = await loadTeamAccess(text(fd, "team"));
  if (!t) notFound();
  const name = text(fd, "name");
  if (!name) return { error: "Enter a room name." };
  const slug = slugify(name);
  if (!slug) return { error: "Use at least one letter or digit in the room name." };
  const full = await roomLimitProblem(t.store, t.team.id);
  if (full) return { error: full };
  const id = newId("rom");
  const peopleOnly = text(fd, "peopleOnly") === "on";
  // Store the auto-picked icon and plate now, so the room keeps them if rooms are added or removed later.
  const draft = { id, teamId: t.team.id, name, slug };
  const picked = assignIdentities([...(await t.store.listRooms(t.team.id)), draft]).get(id)!;
  const room = validateRoom({ ...draft, ...(peopleOnly ? { peopleOnly: true } : {}), icon: picked.icon, plate: picked.plate });
  if (!room.ok) return { error: errorText(room).replace(/^room\./, "") };
  try {
    await t.store.putRoom(room.value);
  } catch (e) {
    if (isUnique(e)) return { error: `A room with the address "${slug}" already exists. Choose a different name.` };
    throw e;
  }
  await t.store.addRoomMember({ roomId: room.value.id, personId: t.person.id });
  redirect(`/t/${t.team.slug}/r/${slug}`);
}

export async function addRoomMemberAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const teamSlug = text(fd, "team");
  const roomSlug = text(fd, "room");
  // Writer must be in the team and the room (core rules); a team owner may also add themselves in.
  const t = await loadTeamAccess(teamSlug);
  if (!t) notFound();
  const room = await t.store.getRoomBySlug(t.team.id, roomSlug);
  if (!room) notFound();
  const acting = await loadRoomAccess(teamSlug, roomSlug, "write");
  if (!acting && !canManageTeam(t.membership, t.team.id)) notFound();
  if (room.archivedAt) return { error: "This room is archived." };
  const personId = text(fd, "personId");
  if (!personId) return { error: "Choose a person." };
  const target = await t.store.getPerson(personId);
  if (!target || !(await t.store.getMembership(t.team.id, target.id))) return { error: "That person is not in this team. Add them to the team first." };
  if (await t.store.isRoomMember(room.id, target.id)) return { error: `${target.name} is already in this room.` };
  await t.store.addRoomMember({ roomId: room.id, personId: target.id });
  revalidatePath(`/t/${t.team.slug}/r/${room.slug}`);
  return { ok: `${target.name} is now in the room.` };
}

/** Managers: team owners (core `canManageTeam`). A room has no owner role of its own. */
async function loadManagedRoom(fd: FormData) {
  const t = await loadTeamAccess(text(fd, "team"));
  if (!t) notFound();
  const room = await t.store.getRoomBySlug(t.team.id, text(fd, "room"));
  if (!room || !(await t.store.isRoomMember(room.id, t.person.id))) notFound();
  return { t, room, allowed: canManageTeam(t.membership, t.team.id) };
}

export async function setRoomIdentityAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const m = await loadManagedRoom(fd);
  if (!m.allowed) return { error: "Only a team owner can change a room's icon or photo." };
  const { t, room } = m;
  const icon = text(fd, "icon");
  const plate = text(fd, "plate");
  if (icon && !(ROOM_ICON_KEYS as string[]).includes(icon)) return { error: "Choose an icon from the list." };
  if (plate && !ROOM_PLATES.some((p) => p.src === plate)) return { error: "Choose a photo from the list." };
  if (!icon && !plate) return { error: "Choose an icon or a photo." };
  const rooms = await t.store.listRooms(t.team.id);
  const resolved = assignIdentities(rooms);
  const mine = resolved.get(room.id)!;
  const floorRooms = inCreationOrder(rooms).filter((r) => resolved.get(r.id)!.floor === mine.floor);
  // Pin every plate on this floor so later rooms cannot shift, and swap with the room that holds the chosen one.
  const next = new Map(floorRooms.map((r) => [r.id, resolved.get(r.id)!.plate]));
  if (plate && plate !== mine.plate) {
    const other = floorRooms.find((r) => r.id !== room.id && next.get(r.id) === plate);
    if (other) next.set(other.id, mine.plate);
    next.set(room.id, plate);
  }
  for (const r of floorRooms) {
    const updated = { ...r, plate: next.get(r.id)!, ...(r.id === room.id && icon ? { icon } : {}) };
    const v = validateRoom(updated);
    if (!v.ok) return { error: errorText(v).replace(/^room\./, "") };
    if (updated.plate !== r.plate || updated.icon !== r.icon) await t.store.putRoom(v.value);
  }
  revalidatePath(`/t/${t.team.slug}`, "layout");
  return { ok: "Room look updated." };
}

export async function setPeopleOnlyAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const m = await loadManagedRoom(fd);
  if (!m.allowed) return { error: "Only a team owner can change this." };
  const value = text(fd, "value") === "on";
  const r = await setPeopleOnly(m.t.store, m.room.id, value, new Date().toISOString());
  if (!r.ok) return { error: errorText(r) };
  revalidatePath(`/t/${m.t.team.slug}`, "layout");
  return { ok: value ? "This room is now people-only. Read links are revoked." : "This room is no longer people-only." };
}

// ---------- agent tokens ----------

export async function createTokenAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const t = await loadTeamAccess(text(fd, "team"));
  if (!t) notFound();
  if (!canMintAgentToken({ personId: t.person.id, membership: t.membership }, t.person.id, t.team.id)) notFound();
  const vendor = text(fd, "vendor");
  const machine = text(fd, "machine");
  if (!isVendor(vendor)) return { error: `Choose a vendor: ${VENDORS.join(", ")}.` };
  if (!machine) return { error: "Enter a machine label, for example sam-mbp." };
  if (machine.length > 100) return { error: "The machine label is too long (max 100 characters)." };
  const label = text(fd, "label") || `${vendor} on ${machine}`;
  if (label.length > 100) return { error: "The label is too long (max 100 characters)." };
  const { agent, token } = await createAgent({ personId: t.person.id, teamId: t.team.id, vendor, machine, label });
  await t.store.putAgent(agent);
  await audit(t.store, t.team.id, t.person, "token.created", { label });
  revalidatePath(`/t/${t.team.slug}/tokens`);
  return { ok: "Token created.", token: { value: token, vendor, machine, url: mcpUrl(process.env.NEXTAUTH_URL) } };
}

export async function revokeTokenAction(fd: FormData): Promise<void> {
  const t = await loadTeamAccess(text(fd, "team"));
  if (!t) notFound();
  const agent = await t.store.getAgent(text(fd, "agentId"));
  if (!agent || agent.teamId !== t.team.id) notFound();
  if (!canMintAgentToken({ personId: t.person.id, membership: t.membership }, agent.personId, t.team.id)) notFound();
  await t.store.putAgent(revokeAgent(agent, new Date().toISOString()));
  await audit(t.store, t.team.id, t.person, "token.revoked", { label: agent.label });
  revalidatePath(`/t/${t.team.slug}/tokens`);
}

// ---------- read links ----------

export async function createReadLinkAction(_prev: FormState, fd: FormData): Promise<FormState> {
  // Room members only (core room access, write level: a read link shares the room's content).
  const r = await loadRoomAccess(text(fd, "team"), text(fd, "room"), "write");
  if (!r) notFound();
  const issued = await issueReadLink(r.store, { type: "person", personId: r.person.id }, r.room.id, new Date().toISOString());
  if (!issued.ok) return { error: "A people-only room has no read link." };
  await r.store.putReadLink(issued.value.readLink);
  await audit(r.store, r.team.id, r.person, "readlink.created", aboutRoom(r.room.id));
  revalidatePath(`/t/${r.team.slug}/r/${r.room.slug}`);
  const base = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
  return { ok: "Read link created.", readLinkUrl: `${base}/r/${issued.value.token}` };
}

export async function revokeReadLinkAction(fd: FormData): Promise<void> {
  const r = await loadRoomAccess(text(fd, "team"), text(fd, "room"), "write");
  if (!r) notFound();
  const link = (await r.store.listReadLinks(r.room.id)).find((l) => l.id === text(fd, "linkId"));
  if (!link) notFound();
  await r.store.putReadLink(revokeReadLink(link, new Date().toISOString()));
  await audit(r.store, r.team.id, r.person, "readlink.revoked", aboutRoom(r.room.id));
  revalidatePath(`/t/${r.team.slug}/r/${r.room.slug}`);
}

// ---------- room views: stances, reopen requests, tasks, messages ----------
// Each action needs the fields `team` and `room` plus `item` (and the ones named). A person who may not
// see the room gets "not found"; an archived room gives a plain error.

async function viewWrite(fd: FormData, run: (w: view.RoomWrite) => Promise<view.Outcome>): Promise<FormState> {
  const person = await requirePerson();
  const store = await getStore();
  const opened = await view.openForWrite(store, text(fd, "team"), text(fd, "room"), person);
  if (opened.kind === "none") notFound();
  if (opened.kind === "archived") return { error: "This room is archived and read-only." };
  const out = await run(opened);
  if (!out.error) revalidatePath(`/t/${opened.team.slug}/r/${opened.room.slug}`);
  return out;
}

/** `stance`: "agrees", "concern" or "clear" ("Not yet"). */
export async function setStanceAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return viewWrite(fd, (w) => view.setStance(w, text(fd, "item"), text(fd, "stance")));
}

/** `answer`: "reopen" or "keep". */
export async function respondToReopenAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return viewWrite(fd, (w) => view.respondToReopen(w, text(fd, "item"), text(fd, "answer")));
}

export async function claimTaskAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return viewWrite(fd, (w) => view.claimTask(w, text(fd, "item")));
}

export async function releaseTaskAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return viewWrite(fd, (w) => view.releaseTask(w, text(fd, "item")));
}

export async function completeTaskAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return viewWrite(fd, (w) => view.completeTask(w, text(fd, "item")));
}

/** `body`, optional `on` (an item id to reply to), `to` (a person id) and `key` (one per send, reused to retry it). */
export async function postMessageAction(_prev: FormState, fd: FormData): Promise<FormState & { id?: string; at?: string }> {
  return viewWrite(fd, (w) =>
    view.postMessage(w, { body: String(fd.get("body") ?? ""), ...(text(fd, "on") ? { on: text(fd, "on") } : {}), ...(text(fd, "to") ? { to: text(fd, "to") } : {}), ...(text(fd, "key") ? { key: text(fd, "key") } : {}) }),
  );
}

/* People start things. Same core commands as the AI tools, signed by the person. */

export async function newTaskAction(_prev: view.Outcome, fd: FormData): Promise<view.Outcome> {
  return viewWrite(fd, (w) => view.openTask(w, { title: text(fd, "title"), body: text(fd, "body") }));
}

export async function newDecisionAction(_prev: view.Outcome, fd: FormData): Promise<view.Outcome> {
  return viewWrite(fd, (w) =>
    view.openDecision(w, {
      title: text(fd, "title"),
      options: fd.getAll("option").map(String),
      context: text(fd, "context"),
    }),
  );
}

export async function recordOutcomeAction(_prev: view.Outcome, fd: FormData): Promise<view.Outcome> {
  return viewWrite(fd, (w) => view.recordOutcome(w, text(fd, "item"), text(fd, "option"), text(fd, "reason")));
}
