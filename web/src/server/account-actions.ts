"use server";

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
  const refused = await deleteAccount(store, person);
  return refused ? { error: refused } : { ok: true };
}
