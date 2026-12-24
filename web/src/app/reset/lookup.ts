/** Password reset records, kept as settings under the hash of the link secret. Server only. */
import { sha256Hex, type Store } from "@rooms/core";

export const RESET_TTL_MS = 60 * 60 * 1000;

export const resetKey = async (token: string): Promise<string> => `pwreset:${await sha256Hex(token)}`;

/** The person a live link is for, or null (unknown, used or expired). */
export async function resetPersonId(store: Store, token: string): Promise<string | null> {
  if (!token) return null;
  const raw = await store.getSetting(await resetKey(token));
  if (!raw) return null;
  const rec = JSON.parse(raw) as { personId: string; expiresAt: string };
  return Date.parse(rec.expiresAt) > Date.now() ? rec.personId : null;
}

/** The same rule as sign-up. */
export function passwordProblem(password: string): string | null {
  if (password.length < 12) return "Use a password of at least 12 characters.";
  if (password.length > 512) return "That password is too long (max 512 characters).";
  return null;
}
