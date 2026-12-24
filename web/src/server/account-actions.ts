"use server";

import { inEmailList } from "@rooms/core";
import { requirePerson } from "./access";
import { deleteAccount } from "./account";
import { verifyPassword } from "./auth/password";
import { getStore } from "./store";

/** Confirmed by the current password and the account's typed email. The form signs out on `ok`. */
export async function deleteAccountAction(fd: FormData): Promise<{ ok?: boolean; error?: string }> {
  const person = await requirePerson();
  const store = await getStore();
  const hash = await store.getPasswordHash(person.id);
  if (!hash || !verifyPassword(String(fd.get("current") ?? ""), hash)) return { error: "Your current password is not correct." };
  if (String(fd.get("email") ?? "").trim().toLowerCase() !== person.email.toLowerCase()) {
    return { error: "Type your account email to delete the account." };
  }
  // Site admin is granted by email. A freed admin email could be signed up again by someone else.
  if (inEmailList(process.env.ROOMS_ADMIN_EMAILS, person.email)) {
    return { error: "This account is a site admin. Take its email off the admin list first." };
  }
  const refused = await deleteAccount(store, person);
  return refused ? { error: refused } : { ok: true };
}
