"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import {
  VENDORS,
  canManageTeam,
  canMintAgentToken,
  createAgent,
  createReadLink,
  errorText,
  isStoreError,
  newId,
  revokeAgent,
  revokeReadLink,
  validatePerson,
  validateRoom,
  validateTeam,
} from "@rooms/core";
import { slugify } from "@/lib/slug";
import { isVendor, mcpUrl } from "@/lib/mcp-config";
import { hashPassword } from "./auth/password";
import { loadRoomAccess, loadTeamAccess, requirePerson } from "./access";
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

/** Emails allowed to sign up. Null means sign-up is open. */
function allowedEmails(): string[] | null {
  const raw = process.env.ROOMS_ALLOWED_EMAILS;
  if (!raw || !raw.trim()) return null;
  return raw.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}

// ---------- accounts ----------

export async function signUpAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const name = text(fd, "name");
  const email = text(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!name) return { error: "Enter your name." };
  if (!email) return { error: "Enter your email address." };
  if (password.length < 12) return { error: "Use a password of at least 12 characters." };
  if (password.length > 512) return { error: "That password is too long (max 512 characters)." };
  const allowed = allowedEmails();
  if (allowed && !allowed.includes(email)) return { error: "Sign-up is not open to this email address." };
  const person = validatePerson({ id: newId("per"), email, name });
  if (!person.ok) return { error: errorText(person).replace(/^person\./, "") };
  const store = await getStore();
  try {
    await store.putPerson(person.value);
  } catch (e) {
    if (isUnique(e)) return { error: "An account with this email already exists. Sign in instead." };
    throw e;
  }
  await store.setPasswordHash(person.value.id, hashPassword(password));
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

export async function addTeamMemberAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const t = await loadTeamAccess(text(fd, "team"));
  if (!t) notFound();
  if (!canManageTeam(t.membership, t.team.id)) return { error: "Only a team owner can add people." };
  const email = text(fd, "email").toLowerCase();
  if (!email) return { error: "Enter the person's email address." };
  const target = await t.store.getPersonByEmail(email);
  if (!target) return { error: "No account uses that email. Ask them to sign up first." };
  if (await t.store.getMembership(t.team.id, target.id)) return { error: `${target.name} is already in this team.` };
  await t.store.putMembership({ teamId: t.team.id, personId: target.id, role: "member" });
  revalidatePath(`/t/${t.team.slug}`);
  return { ok: `${target.name} is now in the team.` };
}

// ---------- rooms ----------

export async function createRoomAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const t = await loadTeamAccess(text(fd, "team"));
  if (!t) notFound();
  const name = text(fd, "name");
  if (!name) return { error: "Enter a room name." };
  const slug = slugify(name);
  if (!slug) return { error: "Use at least one letter or digit in the room name." };
  const room = validateRoom({ id: newId("rom"), teamId: t.team.id, name, slug });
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
  revalidatePath(`/t/${t.team.slug}/tokens`);
}

// ---------- read links ----------

export async function createReadLinkAction(_prev: FormState, fd: FormData): Promise<FormState> {
  // Room members only (core room access, write level: a read link shares the room's content).
  const r = await loadRoomAccess(text(fd, "team"), text(fd, "room"), "write");
  if (!r) notFound();
  const { readLink, token } = await createReadLink({
    roomId: r.room.id,
    createdByPersonId: r.person.id,
    createdAt: new Date().toISOString(),
  });
  await r.store.putReadLink(readLink);
  revalidatePath(`/t/${r.team.slug}/r/${r.room.slug}`);
  const base = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
  return { ok: "Read link created.", readLinkUrl: `${base}/r/${token}` };
}

export async function revokeReadLinkAction(fd: FormData): Promise<void> {
  const r = await loadRoomAccess(text(fd, "team"), text(fd, "room"), "write");
  if (!r) notFound();
  const link = (await r.store.listReadLinks(r.room.id)).find((l) => l.id === text(fd, "linkId"));
  if (!link) notFound();
  await r.store.putReadLink(revokeReadLink(link, new Date().toISOString()));
  revalidatePath(`/t/${r.team.slug}/r/${r.room.slug}`);
}
