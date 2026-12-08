/**
 * Agent tokens and read-link tokens (R2-T7). Web Crypto only. Tokens are shown
 * once at creation; only the SHA-256 hash is stored.
 */
import { newId } from "./ids";
import type { Agent, ReadLink, Vendor } from "./schemas";

export const AGENT_TOKEN_PREFIX = "rooms_agent_";
export const READ_LINK_TOKEN_PREFIX = "rooms_read_";

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** 256 bits of randomness, URL-safe. */
export function generateToken(prefix: string): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return prefix + toBase64Url(bytes);
}

export interface NewAgentInput {
  personId: string;
  teamId: string;
  vendor: Vendor;
  machine: string;
  label: string;
}

/** Create an agent record plus its one-time token. Store `agent`; show `token` once. */
export async function createAgent(
  input: NewAgentInput,
  opts?: { id?: string },
): Promise<{ agent: Agent; token: string }> {
  const token = generateToken(AGENT_TOKEN_PREFIX);
  const agent: Agent = { id: opts?.id ?? newId("agt"), ...input, tokenHash: await sha256Hex(token) };
  return { agent, token };
}

export function revokeAgent(agent: Agent, at: string): Agent {
  return agent.revokedAt ? agent : { ...agent, revokedAt: at };
}

export async function createReadLink(
  input: { roomId: string; createdByPersonId: string; createdAt: string },
  opts?: { id?: string },
): Promise<{ readLink: ReadLink; token: string }> {
  const token = generateToken(READ_LINK_TOKEN_PREFIX);
  const readLink: ReadLink = { id: opts?.id ?? newId("rdl"), ...input, tokenHash: await sha256Hex(token) };
  return { readLink, token };
}

export function revokeReadLink(link: ReadLink, at: string): ReadLink {
  return link.revokedAt ? link : { ...link, revokedAt: at };
}
