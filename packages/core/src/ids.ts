/**
 * Sortable random string IDs (ADR-001 #8): 9 chars of base-36 time, 2 chars of
 * a within-millisecond counter, 8 random chars. Web Crypto only.
 */

const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";

let lastTime = 0;
let counter = 0;

function randomChars(n: number): string {
  const bytes = new Uint8Array(n);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += ALPHABET[b % 36];
  return out;
}

export function newId(prefix?: string, nowMs: number = Date.now()): string {
  let t = nowMs;
  if (t <= lastTime) {
    t = lastTime;
    counter += 1;
  } else {
    lastTime = t;
    counter = 0;
  }
  const time = t.toString(36).padStart(9, "0");
  const seq = (counter % 1296).toString(36).padStart(2, "0");
  const id = `${time}${seq}${randomChars(8)}`;
  return prefix ? `${prefix}_${id}` : id;
}
