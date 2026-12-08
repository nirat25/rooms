/**
 * Test-only Node server (never part of src/, which stays Web-standard).
 * Wraps createMcpHandler in node:http over a SQLite file store, seeded with the
 * shared fixtures. Prints one JSON line on stdout when it listens:
 *   {"ready":true,"port":N,"pid":N,"tokens":{...}}
 * Usage: node server.mjs <sqlite-file>
 */
import { createServer } from "node:http";
import { createSqliteStore } from "@rooms/store/sqlite";
import { makeClock, seed } from "@rooms/core/testing/fixtures";
import { createMcpHandler } from "../../src";

const dbPath = process.argv[2];
if (!dbPath) throw new Error("usage: server <sqlite-file>");

const store = createSqliteStore({ path: dbPath });
await store.migrate();
const s = await seed(store, { now: makeClock() });
const handler = createMcpHandler({ store, now: () => new Date().toISOString(), baseUrl: "http://localhost" });

const server = createServer(async (req, res) => {
  try {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
    const hasBody = req.method !== "GET" && req.method !== "HEAD";
    const request = new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers, ...(hasBody ? { body: Buffer.concat(chunks) } : {}) });
    const response = await handler(request);
    const out: Record<string, string> = {};
    response.headers.forEach((v, k) => (out[k] = v));
    res.writeHead(response.status, out);
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (e) {
    res.writeHead(500, { "content-type": "text/plain" });
    res.end(String(e));
  }
});

// Port 0: the OS picks a free port, and we report it.
server.listen(0, "127.0.0.1", () => {
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  console.log(JSON.stringify({ ready: true, port, pid: process.pid, tokens: s.tokens }));
});

const stop = () => {
  server.close();
  void store.close().finally(() => process.exit(0));
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
