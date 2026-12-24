/**
 * Client ID Metadata Documents (draft-ietf-oauth-client-id-metadata-document), the registration
 * path the current MCP spec prefers. The client id is an https URL; we fetch the JSON document
 * it points to. The fetch is server-side and the URL is attacker-chosen, so it is locked down:
 * https only, default port, no redirects, public addresses only (checked at connect time, so DNS
 * rebinding cannot swap the address), small body, short timeout.
 */
import { lookup as dnsLookup } from "node:dns";
import { request } from "node:https";
import { isIP } from "node:net";
import { validateClientMetadata, type OAuthClient } from "@rooms/core";

export const CIMD_MAX_BYTES = 32 * 1024;
export const CIMD_TIMEOUT_MS = 4000;

/** True when the client id is shaped like a metadata document URL (so it is not a DCR id). */
export const looksLikeCimdId = (id: string): boolean => /^https:\/\//i.test(id);

/** Why a client id URL is unacceptable, or null. */
export function cimdUrlProblem(id: string): string | null {
  let u: URL;
  try {
    u = new URL(id);
  } catch {
    return "client_id is not a valid URL";
  }
  if (u.protocol !== "https:") return "client_id must be an https URL";
  if (u.username || u.password) return "client_id must not contain credentials";
  if (u.hash || id.includes("#")) return "client_id must not contain a fragment";
  if (u.port) return "client_id must use the default https port";
  if (u.pathname === "/" || u.pathname === "") return "client_id must have a path";
  if (id.split("?")[0]!.split("/").some((s) => s === "." || s === "..")) return "client_id must not contain dot segments";
  if (id.length > 2048) return "client_id is too long";
  const h = u.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return "client_id host is not public";
  if (isIP(h.replace(/^\[|\]$/g, "")) && !isPublicIp(h.replace(/^\[|\]$/g, ""))) return "client_id host is not public";
  return null;
}

function v4Public(ip: string): boolean {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b, c] = p as [number, number, number];
  if (a === 0 || a === 10 || a === 127) return false;
  if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
  if (a === 169 && b === 254) return false; // link local, cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
  if (a === 192 && b === 88 && c === 99) return false;
  if (a === 192 && b === 168) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  if (a === 198 && b === 51 && c === 100) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  if (a >= 224) return false; // multicast, reserved, broadcast
  return true;
}

/** Only global unicast addresses are public. IPv4 (also mapped into IPv6) uses the IPv4 table. */
export function isPublicIp(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return v4Public(ip);
  if (kind !== 6) return false;
  const lower = ip.toLowerCase();
  const dotted = /^(?:0{0,4}:){0,5}:?ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(lower) ?? /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(lower);
  if (dotted) return v4Public(dotted[1]!);
  const hexMapped = /^(?:0{0,4}:){0,5}:?ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(lower);
  if (hexMapped) {
    const hi = parseInt(hexMapped[1]!, 16);
    const lo = parseInt(hexMapped[2]!, 16);
    return v4Public(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  }
  const first = parseInt(lower.split(":")[0] || "0", 16);
  if (first < 0x2000 || first > 0x3fff) return false; // outside 2000::/3
  if (lower.startsWith("2001:db8:") || lower.startsWith("2001:0db8:")) return false; // documentation
  if (lower.startsWith("2002:")) return false; // 6to4 can embed a private v4 address
  return true;
}

/** Parse and validate a fetched document. `id` is the URL the document was fetched from. */
export function parseClientMetadataDocument(
  id: string,
  text: string,
  now: string,
): { ok: true; client: OAuthClient } | { ok: false; description: string } {
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    return { ok: false, description: "The client metadata document is not valid JSON." };
  }
  if (typeof doc !== "object" || doc === null || (doc as { client_id?: unknown }).client_id !== id) {
    return { ok: false, description: "The client_id inside the document must equal the document URL." };
  }
  const v = validateClientMetadata(doc);
  if (!v.ok) return { ok: false, description: v.description };
  return { ok: true, client: { id, name: v.value.name, redirectUris: v.value.redirectUris, method: "cimd", createdAt: now } };
}

type LookupCb = (err: NodeJS.ErrnoException | null, address: string | { address: string; family: number }[], family?: number) => void;

function safeLookup(hostname: string, options: unknown, cb: LookupCb): void {
  dnsLookup(hostname, { all: true }, (err, addrs) => {
    if (err) return cb(err, "", 0);
    const list = Array.isArray(addrs) ? addrs : [];
    if (list.length === 0 || list.some((a) => !isPublicIp(a.address))) {
      return cb(Object.assign(new Error("client_id host is not a public address"), { code: "EACCES" }) as NodeJS.ErrnoException, "", 0);
    }
    const wantsAll = typeof options === "object" && options !== null && (options as { all?: boolean }).all;
    if (wantsAll) return cb(null, list);
    return cb(null, list[0]!.address, list[0]!.family);
  });
}

type Fetched = { ok: true; text: string } | { ok: false; description: string };

const HEADERS = { accept: "application/json", "user-agent": "Rooms-OAuth/1" };

/**
 * Workers has no `lookup` hook. Cloudflare's edge refuses IP literals and hosts that resolve to private or loopback ranges:
 * https://developers.cloudflare.com/workers/runtime-apis/fetch/#outbound-fetch-ip-protections
 */
async function fetchOnWorkers(id: string): Promise<Fetched> {
  const signal = AbortSignal.timeout(CIMD_TIMEOUT_MS);
  const bad = (d: string): Fetched => ({ ok: false, description: signal.aborted ? "The client metadata document took too long." : d });
  let res: Response;
  try {
    res = await fetch(id, { redirect: "manual", signal, headers: HEADERS });
  } catch {
    return bad("Could not fetch the client metadata document.");
  }
  if (res.status !== 200) {
    await res.body?.cancel().catch(() => {});
    return bad(`The client metadata document answered ${res.status || "no status"}.`);
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    const reader = res.body?.getReader();
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > CIMD_MAX_BYTES) {
        await reader.cancel().catch(() => {});
        return bad("The client metadata document is too large.");
      }
      chunks.push(value);
    }
  } catch {
    return bad("Could not read the client metadata document.");
  }
  return { ok: true, text: Buffer.concat(chunks).toString("utf8") };
}

/** Fetch the document. Never follows redirects. */
export function fetchClientMetadataDocument(id: string): Promise<Fetched> {
  if (globalThis.navigator?.userAgent === "Cloudflare-Workers") return fetchOnWorkers(id);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (r: Fetched) => {
      if (settled) return;
      settled = true;
      resolve(r);
    };
    const bad = (d: string) => finish({ ok: false, description: d });
    let req: ReturnType<typeof request>;
    try {
      req = request(
        id,
        { method: "GET", headers: HEADERS, lookup: safeLookup as never, timeout: CIMD_TIMEOUT_MS },
        (res) => {
          if (res.statusCode !== 200) {
            res.resume();
            return bad(`The client metadata document answered ${res.statusCode ?? "no status"}.`);
          }
          const chunks: Buffer[] = [];
          let size = 0;
          res.on("data", (c: Buffer) => {
            size += c.length;
            if (size > CIMD_MAX_BYTES) {
              bad("The client metadata document is too large.");
              req.destroy();
              return;
            }
            chunks.push(c);
          });
          res.on("end", () => finish({ ok: true, text: Buffer.concat(chunks).toString("utf8") }));
          res.on("error", () => bad("Could not read the client metadata document."));
        },
      );
    } catch {
      return bad("Could not fetch the client metadata document.");
    }
    req.on("timeout", () => {
      bad("The client metadata document took too long.");
      req.destroy();
    });
    req.on("error", () => bad("Could not fetch the client metadata document."));
    req.end();
  });
}
