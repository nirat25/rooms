import { MemoryStore } from "@rooms/core";
import type { Store } from "@rooms/core";
import { createMcpHandler, type AskFn } from "../src";
// The fixtures are not part of core's public exports (see report): import by path.
import { makeClock, seed, type Seed } from "../../core/src/testing/fixtures";

export interface Harness extends Seed {
  store: Store;
  handler: (r: Request) => Promise<Response>;
  now: () => string;
}

export async function setup(opts: { ask?: AskFn; store?: Store; baseUrl?: string } = {}): Promise<Harness> {
  const store = opts.store ?? new MemoryStore();
  const now = makeClock();
  const s = await seed(store, { now });
  const handler = createMcpHandler({ store, now, ...(opts.ask ? { ask: opts.ask } : {}), ...(opts.baseUrl ? { baseUrl: opts.baseUrl } : {}) });
  return { ...s, store, handler, now };
}

export function mcpRequest(body: unknown, token?: string | null, extra: Record<string, string> = {}, method = "POST"): Request {
  return new Request("http://rooms.test/api/mcp", {
    method,
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
  });
}

let nextId = 1;
export async function rpc(h: Harness, token: string | null, method: string, params?: unknown) {
  const res = await h.handler(mcpRequest({ jsonrpc: "2.0", id: nextId++, method, ...(params ? { params } : {}) }, token));
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
}

export interface ToolResult {
  isError?: boolean;
  content: Array<{ type: string; text: string }>;
  structuredContent?: any;
  _meta?: any;
}

export async function call(h: Harness, token: string, name: string, args: Record<string, unknown> = {}): Promise<ToolResult> {
  const r = await rpc(h, token, "tools/call", { name, arguments: args });
  if (r.status !== 200 || !r.body?.result) throw new Error(`unexpected ${r.status}: ${JSON.stringify(r.body)}`);
  return r.body.result as ToolResult;
}

export const textOf = (r: ToolResult): string => r.content.map((c) => c.text).join("\n");
