import { commands, sha256Hex } from "@rooms/core";
import type { Agent, Author, CommandContext, ItemDraft, LinkKind, Person, Store, Vendor } from "@rooms/core";
import { isPublicSite } from "@/lib/site";

/**
 * The public demo room, served read-only at /r/demo.
 *
 * Only built when isPublicSite() is true. Everything has a stable id, so the seed is
 * idempotent and safe if two requests (or two server processes) race: a step whose item
 * already exists is skipped. The demo people have no password hash, so they cannot sign in,
 * and each AI has a random token hash whose token was never kept, so no AI can act as them.
 */
export const DEMO_TOKEN = "demo";
const ROOM_ID = "room_demo";
const TEAM_ID = "team_demo";

const g = globalThis as typeof globalThis & { __roomsDemo?: Promise<void>; __roomsDemoDone?: boolean };

/**
 * Resolve once the demo room exists; a failure is never cached. On Node, concurrent callers share one run.
 * On Workers a promise must not cross requests (its I/O belongs to the request that started it), so only
 * a "done" flag is shared and overlapping first requests each run the idempotent seed.
 */
export function ensureDemoRoomOnce(store: Store): Promise<void> {
  if (!isPublicSite()) return Promise.reject(new Error("Demo room is off."));
  if (globalThis.navigator?.userAgent === "Cloudflare-Workers") {
    if (g.__roomsDemoDone) return Promise.resolve();
    return ensureDemoRoom(store).then(() => {
      g.__roomsDemoDone = true;
    });
  }
  if (!g.__roomsDemo) {
    const p = ensureDemoRoom(store).catch((e) => {
      if (g.__roomsDemo === p) delete g.__roomsDemo;
      throw e;
    });
    g.__roomsDemo = p;
  }
  return g.__roomsDemo;
}

interface Who {
  person: Person;
  agent?: Agent;
  author: Author;
}

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export async function ensureDemoRoom(store: Store): Promise<void> {
  const tokenHash = await sha256Hex(DEMO_TOKEN);
  if (await store.getReadLinkByTokenHash(tokenHash)) return; // written last, so it marks "complete"

  // Times are relative to the moment of first creation, so the week reads as recent.
  const start = Date.now() - 4 * DAY;
  const created = (offsetMs: number) => new Date(start + offsetMs).toISOString();
  let cur = created(0);
  let nextId = "";
  let lnk = 0;
  const ctx: CommandContext = {
    store,
    now: () => cur,
    newId: (prefix) => (prefix === "lnk" ? `${nextId}_lnk${++lnk}` : nextId),
  };
  const at = (offsetMs: number) => {
    cur = created(offsetMs);
  };

  await store.putTeam({ id: TEAM_ID, name: "Demo team", slug: "demo-team" });
  const people: Record<string, Person> = {};
  for (const name of ["Maya", "Theo", "Sam", "Lee"]) {
    const person: Person = { id: `p_demo_${name.toLowerCase()}`, email: `${name.toLowerCase()}@demo.invalid`, name };
    people[name] = person;
    await store.putPerson(person);
    await store.putMembership({ teamId: TEAM_ID, personId: person.id, role: name === "Maya" ? "owner" : "member" });
  }
  await store.putRoom({ id: ROOM_ID, teamId: TEAM_ID, name: "Launch plan", slug: "launch-plan" });
  for (const p of Object.values(people)) await store.addRoomMember({ roomId: ROOM_ID, personId: p.id });

  const who = async (name: string, vendor?: Vendor, tool?: string): Promise<Who> => {
    const person = people[name];
    if (!vendor || !tool) return { person, author: { personId: person.id, agentId: null } };
    const agent: Agent = {
      id: `agt_demo_${name.toLowerCase()}_${tool.toLowerCase()}`,
      personId: person.id,
      teamId: TEAM_ID,
      vendor,
      machine: `${name.toLowerCase()}-laptop`,
      label: `${name}'s ${tool}`,
      tokenHash: await sha256Hex(`${crypto.randomUUID()}${crypto.randomUUID()}`),
      createdAt: created(0),
    };
    await store.putAgent(agent);
    return { person, agent, author: { personId: person.id, agentId: agent.id } };
  };
  const maya = await who("Maya", "claude", "Claude");
  const theoCursor = await who("Theo", "cursor", "Cursor");
  const theoCodex = await who("Theo", "codex", "Codex");
  const sam = await who("Sam");
  const samChat = await who("Sam", "chatgpt", "ChatGPT");
  const lee = await who("Lee", "gemini", "Gemini");

  /** Post once under a stable id. Returns the existing item when an earlier run already made it. */
  async function post(id: string, offsetMs: number, w: Who, draft: ItemDraft, links: Array<{ kind: LinkKind; toId: string }> = []) {
    if (await store.getItem(id)) return;
    at(offsetMs);
    nextId = id;
    lnk = 0;
    const r = await commands.postItem(ctx, ROOM_ID, w.author, draft, { links });
    if (!r.ok && r.code !== "exists") throw new Error(`Demo seed failed at ${id}: ${r.errors.join("; ")}`);
  }
  /** Run a state change once. A conflict means another run already did it. */
  async function change(offsetMs: number, run: () => Promise<{ ok: boolean; code?: string; errors?: string[] }>) {
    at(offsetMs);
    const r = await run();
    if (!r.ok && r.code !== "conflict" && r.code !== "invalid") throw new Error(`Demo seed failed: ${(r.errors ?? []).join("; ")}`);
  }

  const D = "itm_demo_decision";
  await post(D, 0, maya, {
    kind: "decision",
    title: "Which market do we launch in first: US or EU?",
    options: [
      { id: "o_us", title: "US first. EU six weeks later.", summary: "Payments are ready. No new data region yet." },
      { id: "o_eu", title: "EU first.", summary: "Most of the waitlist is in the EU. Needs a new data region." },
    ],
  });
  await post("itm_demo_ev_waitlist", 10 * MIN, maya, { kind: "evidence", subtype: "claim", body: "62% of the waitlist is in the EU." }, [{ kind: "about", toId: D }]);
  await post("itm_demo_ev_region", 25 * MIN, theoCursor, { kind: "evidence", subtype: "assumption", body: "EU data region adds 3 weeks." }, [{ kind: "supports", toId: D }]);
  await post("itm_demo_ev_hosting", 40 * MIN, theoCodex, { kind: "evidence", subtype: "claim", body: "EU hosting costs 18% more." }, [{ kind: "about", toId: D }]);
  await post("itm_demo_ev_payments", 1 * HOUR, samChat, { kind: "evidence", subtype: "claim", body: "US payment partner is ready now." }, [{ kind: "supports", toId: D }]);
  await post("itm_demo_ev_gdpr", 80 * MIN, lee, { kind: "evidence", subtype: "risk", body: "GDPR review needs legal sign-off." }, [{ kind: "about", toId: D }]);
  await post("itm_demo_q_billing", 2 * HOUR, sam, { kind: "evidence", subtype: "question", body: "Can we start EU billing later?" }, [{ kind: "about", toId: D }]);
  await post("itm_demo_msg_billing", 3 * HOUR, maya, {
    kind: "message",
    body: "Yes. EU billing can wait for the data region. The partner supports both.",
    parentId: "itm_demo_q_billing",
  });

  await change(1 * DAY, () => commands.setAgreement(ctx, D, maya.author, "agrees"));
  await change(1 * DAY + 20 * MIN, () => commands.setAgreement(ctx, D, theoCursor.author, "agrees"));
  await change(1 * DAY + 45 * MIN, () => commands.setAgreement(ctx, D, lee.author, "concern", "Most of our waitlist is in the EU."));
  await change(1 * DAY + 2 * HOUR, () => commands.decide(ctx, D, sam.author, "o_us"));

  await post("itm_demo_check", 1 * DAY + 3 * HOUR, maya, {
    kind: "check",
    decisionId: D,
    condition: "EU waitlist passes 70%.",
    ownerPersonId: people.Maya.id,
    dueOn: created(6 * 7 * DAY).slice(0, 10),
  });

  const T = "itm_demo_task";
  await post(
    T,
    1 * DAY + 4 * HOUR,
    sam,
    { kind: "task", title: "Set up US payments", body: "Connect the payment partner. Test one charge in the sandbox." },
    [{ kind: "implements", toId: D }],
  );
  await change(2 * DAY, () => commands.claimTask(ctx, T, samChat.author));
  await post("itm_demo_msg_told", 2 * DAY + 2 * MIN, samChat, {
    kind: "message",
    body: "I have T-1. Pick something else.",
    to: { agentId: theoCodex.agent!.id },
  });
  await post("itm_demo_msg_codex", 2 * DAY + 6 * MIN, theoCodex, {
    kind: "message",
    body: "Understood. I will write up the EU data region notes instead.",
    to: { agentId: samChat.agent!.id },
  });
  await post("itm_demo_msg_lee", 2 * DAY + 3 * HOUR, lee, {
    kind: "message",
    body: "I will ask legal for the GDPR review date. Will post it here.",
  });
  await post("itm_demo_msg_sam", 3 * DAY, sam, {
    kind: "message",
    body: "Sandbox charge works. Live keys are next.",
  });

  // Last: the read link. Its presence marks the seed as complete.
  await store.putReadLink({ id: "rdl_demo", roomId: ROOM_ID, tokenHash, createdByPersonId: people.Maya.id, createdAt: created(0) });
}
