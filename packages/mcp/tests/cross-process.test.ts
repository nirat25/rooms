/// <reference types="node" />
/**
 * R3-T6: two AIs in separate OS processes hand off a task through one room,
 * over real HTTP on localhost. The server and both clients are child processes
 * (test-only code in tests/cross-process/). They are bundled to plain JS first,
 * because Node cannot run this package's extensionless TypeScript imports.
 */
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { rolldown } from "rolldown";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const HERE = resolve(import.meta.dirname, "cross-process");
const children = new Set<ChildProcessWithoutNullStreams>();
let tmp = "";

/** A child process with a line reader on stdout and a captured stderr. */
class Proc {
  readonly child: ChildProcessWithoutNullStreams;
  stderr = "";
  exited = false;
  private waiters: Array<{ ok: (line: string) => void; fail: (e: Error) => void }> = [];
  private lines: string[] = [];

  constructor(script: string, args: string[]) {
    this.child = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", script, ...args], { stdio: ["pipe", "pipe", "pipe"] });
    children.add(this.child);
    this.child.stderr.on("data", (d) => (this.stderr += String(d)));
    this.child.on("exit", () => {
      this.exited = true;
      children.delete(this.child);
      for (const w of this.waiters.splice(0)) w.fail(new Error(`process exited early. stderr: ${this.stderr}`));
    });
    createInterface({ input: this.child.stdout }).on("line", (line) => {
      const w = this.waiters.shift();
      if (w) w.ok(line);
      else this.lines.push(line);
    });
  }

  nextLine(timeoutMs = 15_000): Promise<string> {
    const queued = this.lines.shift();
    if (queued !== undefined) return Promise.resolve(queued);
    if (this.exited) return Promise.reject(new Error(`process already exited. stderr: ${this.stderr}`));
    return new Promise((ok, fail) => {
      const timer = setTimeout(() => fail(new Error(`timed out waiting for output. stderr: ${this.stderr}`)), timeoutMs);
      this.waiters.push({
        ok: (l) => (clearTimeout(timer), ok(l)),
        fail: (e) => (clearTimeout(timer), fail(e)),
      });
    });
  }

  async json(): Promise<any> {
    return JSON.parse(await this.nextLine());
  }

  async stop(): Promise<void> {
    if (this.exited) return;
    const done = new Promise<void>((r) => this.child.once("exit", () => r()));
    this.child.stdin.end();
    this.child.kill("SIGTERM");
    await Promise.race([done, new Promise((r) => setTimeout(r, 3000))]);
    if (!this.exited) this.child.kill("SIGKILL");
  }
}

interface Reply {
  id: number;
  isError: boolean;
  text: string;
  data: any;
  errorCode: string | null;
}

/** One client process: send a tool call, read its reply line. */
class Agent extends Proc {
  private seq = 0;
  async call(tool: string, args: Record<string, unknown> = {}): Promise<Reply> {
    const id = ++this.seq;
    this.child.stdin.write(JSON.stringify({ id, tool, args }) + "\n");
    const reply = (await this.json()) as Reply;
    expect(reply.id).toBe(id);
    return reply;
  }
}

async function bundle(entry: string, out: string) {
  const b = await rolldown({
    input: entry,
    platform: "node",
    resolve: { extensions: [".ts", ".js", ".mjs", ".json"] },
    logLevel: "silent",
    // Bundle everything except Node built-ins: the output runs from a temp dir with no node_modules.
    external: [/^node:/],
  });
  await b.write({ file: out, format: "esm" });
  await b.close();
}

let server: Proc | undefined;
const agents: Agent[] = [];

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), "rooms-xproc-"));
  await Promise.all([bundle(join(HERE, "server.ts"), join(tmp, "server.mjs")), bundle(join(HERE, "client.ts"), join(tmp, "client.mjs"))]);
}, 60_000);

// Runs even when the test fails: stop every child, then delete the temp dir.
afterAll(async () => {
  await Promise.all([...agents, server].filter((p): p is Proc => !!p).map((p) => p.stop()));
  for (const c of children) c.kill("SIGKILL");
  if (tmp) rmSync(tmp, { recursive: true, force: true });
});

describe("cross-process hand-off (R3-T6)", () => {
  it("two clients in separate processes claim, message and hand off a task through one room", async () => {
    server = new Proc(join(tmp, "server.mjs"), [join(tmp, "rooms.sqlite")]);
    const ready = await server.json();
    expect(ready.ready).toBe(true);
    const url = `http://127.0.0.1:${ready.port}/api/mcp`;

    const A = new Agent(join(tmp, "client.mjs"), [url, ready.tokens.samAgent, "A"]); // Sam's Claude Code
    const B = new Agent(join(tmp, "client.mjs"), [url, ready.tokens.devAgent, "B"]); // Dev's ChatGPT
    agents.push(A, B);
    const a = await A.json();
    const b = await B.json();
    expect(a.ready && b.ready).toBe(true);
    expect(new Set([a.pid, b.pid, ready.pid, process.pid]).size).toBe(4);

    // A posts and claims T-1.
    const post = await A.call("room_post", { room: "launch", kind: "task", title: "Write the changelog" });
    expect(post.isError, post.text).toBe(false);
    expect(post.data.item.ref).toBe("T-1");
    const claimA = await A.call("room_task", { room: "launch", task: "T-1", action: "claim" });
    expect(claimA.data.item.status).toBe("claimed");

    // B, in another process, tries to claim T-1 and gets a readable conflict.
    const claimB = await B.call("room_task", { room: "launch", task: "T-1", action: "claim" });
    expect(claimB.isError).toBe(true);
    expect(claimB.errorCode).toBe("conflict");
    expect(claimB.text).toMatch(/^conflict: T-1 is claimed by Sam via claude-code on sam-mbp since .* UTC\. Pick another task or ask Sam\.$/);

    // A queues the follow-up, messages B on T-1, and completes T-1.
    const follow = await A.call("room_post", { room: "launch", kind: "task", title: "Draft the release email", body: "After the changelog is done." });
    expect(follow.data.item.ref).toBe("T-2");
    const note = await A.call("room_message", { room: "launch", to: "Dev's ChatGPT", on: "T-1", body: "Changelog is done. T-2 is yours: draft the release email." });
    expect(note.isError, note.text).toBe(false);
    const done = await A.call("room_task", { room: "launch", task: "T-1", action: "done" });
    expect(done.data.item.status).toBe("done");

    // B reads the message in its inbox and claims the follow-up.
    const inbox = await B.call("room_inbox", { room: "launch" });
    expect(inbox.data.count).toBe(1);
    expect(inbox.data.messages[0].body).toMatch(/T-2 is yours/);
    expect(inbox.data.messages[0].by).toBe("Sam via claude-code (sam-mbp)");
    expect(inbox.data.messages[0].on).toBe("T-1");
    const claimFollow = await B.call("room_task", { room: "launch", task: "T-2", action: "claim" });
    expect(claimFollow.isError, claimFollow.text).toBe(false);
    expect(claimFollow.data.item.status).toBe("claimed");

    // Both processes see the same final state through the shared room.
    for (const p of [A, B]) {
      const show = await p.call("room_show", { room: "launch", item: "T-2" });
      expect(show.isError, show.text).toBe(false);
      expect(show.text).toMatch(/Dev via chatgpt/);
    }
    const t1 = await A.call("room_show", { room: "launch", item: "T-1" });
    expect(t1.data.item.status).toBe("done");

    // Clean shutdown, nothing on stderr.
    await Promise.all([A.stop(), B.stop()]);
    await server.stop();
    expect(A.stderr + B.stderr + server.stderr).toBe("");
  }, 60_000);
});
