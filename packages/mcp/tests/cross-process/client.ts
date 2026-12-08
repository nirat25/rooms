/**
 * Test-only MCP client process. Connects with the SDK's Client over real HTTP,
 * then reads one JSON command per stdin line: {"id":1,"tool":"room_task","args":{...}}
 * and prints one JSON line per command: {"id":1,"isError":false,"text":"...","data":{...},"errorCode":null}.
 * Usage: node client.mjs <url> <token> <label>
 */
import { createInterface } from "node:readline";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const [url, token, label] = process.argv.slice(2);
if (!url || !token || !label) throw new Error("usage: client <url> <token> <label>");

const client = new Client({ name: `cross-process-${label}`, version: "0.0.0" });
await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
console.log(JSON.stringify({ ready: true, label, pid: process.pid }));

const rl = createInterface({ input: process.stdin });
for await (const line of rl) {
  if (!line.trim()) continue;
  const cmd = JSON.parse(line) as { id: number; tool: string; args?: Record<string, unknown> };
  try {
    const r = await client.callTool({ name: cmd.tool, arguments: cmd.args ?? {} });
    const text = (r.content as Array<{ type: string; text?: string }>).map((c) => c.text ?? "").join("\n");
    const meta = r._meta as { error?: { code?: string } } | undefined;
    console.log(JSON.stringify({ id: cmd.id, isError: !!r.isError, text, data: r.structuredContent ?? null, errorCode: meta?.error?.code ?? null }));
  } catch (e) {
    console.log(JSON.stringify({ id: cmd.id, isError: true, text: String(e), data: null, errorCode: "client_exception" }));
  }
}
await client.close();
