"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { canManageTeam, errorText, generateToken, inEmailList, removeTeamMember } from "@rooms/core";
import { RESET_TTL_MS, passwordProblem, resetKey, resetPersonId } from "@/app/reset/lookup";
import { requestOrigin } from "@/landing/origin";
import { TOO_MANY_TRIES } from "@/lib/rate-limit-message";
import { loadTeamAccess, requirePerson } from "./access";
import { endSessions, isDeletedAccount, revokeReadLinksBy } from "./account";
import { aboutPerson, audit } from "./audit";
import { hashPassword, verifyPassword } from "./auth/password";
import { limitByAddress } from "./rate-limit";
import { getStore } from "./store";

export type AdminState = { ok?: string; error?: string; url?: string };

const text = (fd: FormData, key: string): string => String(fd.get(key) ?? "").trim();
const secret = (fd: FormData, key: string): string => String(fd.get(key) ?? "");

/** As in actions.ts: with the env unset there are no site admins. */
const isSiteAdmin = (email: string): boolean => inEmailList(process.env.ROOMS_ADMIN_EMAILS, email);

/** An owner removes a teammate; anyone may leave, unless they are the last owner. */
export async function removeTeamMemberAction(_prev: AdminState, fd: FormData): Promise<AdminState> {
  const t = await loadTeamAccess(text(fd, "team"));
  if (!t) notFound();
  const personId = text(fd, "personId");
  const self = personId === t.person.id;
  if (!self && !canManageTeam(t.membership, t.team.id)) notFound();
  const result = await removeTeamMember(t.store, { teamId: t.team.id, personId, at: new Date().toISOString() });
  if (!result.ok) {
    // A second try after a failure below: the person is already out, their read links may not be.
    if (result.code === "not_found" && !self) await revokeReadLinksBy(t.store, t.team.id, personId, new Date().toISOString());
    return { error: errorText(result) };
  }
  await revokeReadLinksBy(t.store, t.team.id, personId, new Date().toISOString());
  await audit(t.store, t.team.id, t.person, self ? "member.left" : "member.removed", self ? {} : aboutPerson(personId));
  if (self) redirect("/");
  revalidatePath(`/t/${t.team.slug}`);
  return { ok: "Removed." };
}

/** A site admin makes a one-hour, one-use reset link for a teammate. There is no email to send it with. */
export async function createResetLinkAction(_prev: AdminState, fd: FormData): Promise<AdminState> {
  const t = await loadTeamAccess(text(fd, "team"));
  if (!t || !isSiteAdmin(t.person.email)) notFound();
  const personId = text(fd, "personId");
  if (!(await t.store.getMembership(t.team.id, personId))) notFound();
  const token = generateToken("rooms_pwr_");
  const record = { personId, expiresAt: new Date(Date.now() + RESET_TTL_MS).toISOString() };
  await t.store.setSetting(await resetKey(token), JSON.stringify(record));
  await audit(t.store, t.team.id, t.person, "reset.made", aboutPerson(personId));
  return { url: `${await requestOrigin()}/reset?token=${token}` };
}

export async function resetPasswordAction(fd: FormData): Promise<AdminState> {
  const token = text(fd, "token");
  const password = secret(fd, "password");
  const problem = passwordProblem(password) ?? (password !== secret(fd, "confirm") ? "The two passwords are not the same." : null);
  if (problem) return { error: problem };
  if (!(await limitByAddress("resetPassword", await headers()))) return { error: TOO_MANY_TRIES };
  const store = await getStore();
  const personId = await resetPersonId(store, token);
  const person = personId ? await store.getPerson(personId) : null;
  if (!personId || !person || isDeletedAccount(person)) return { error: "This reset link is not valid or has expired." };
  await store.setSetting(await resetKey(token), ""); // spent before the change: one use
  await store.setPasswordHash(personId, hashPassword(password));
  await endSessions(store, personId);
  return { ok: "Your password is changed." };
}

export async function changePasswordAction(fd: FormData): Promise<AdminState> {
  const person = await requirePerson();
  const store = await getStore();
  const hash = await store.getPasswordHash(person.id);
  if (!hash || !verifyPassword(secret(fd, "current"), hash)) return { error: "Your current password is not correct." };
  const password = secret(fd, "password");
  const problem = passwordProblem(password);
  if (problem) return { error: problem };
  await store.setPasswordHash(person.id, hashPassword(password));
  await endSessions(store, person.id); // this session too; AI connections stay
  return { ok: "Your password is changed." };
}
