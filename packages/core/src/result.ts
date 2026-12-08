/** Typed results with messages an AI agent can read and act on. */

export type ErrorCode =
  | "invalid" // input failed validation or a domain rule
  | "not_found"
  | "conflict" // someone else changed the item first (compare-and-set failed)
  | "forbidden"
  | "exists"; // a record with that id or unique key is already there

export type Ok<T> = { ok: true; value: T };
export type Err = { ok: false; code: ErrorCode; errors: string[] };
export type Result<T> = Ok<T> | Err;

export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });

export const err = (code: ErrorCode, ...errors: string[]): Err => ({
  ok: false,
  code,
  errors,
});

export const invalid = (...errors: string[]): Err => err("invalid", ...errors);

/** Join the errors of a failed result into one line. */
export const errorText = (r: Err): string => r.errors.join("; ");
