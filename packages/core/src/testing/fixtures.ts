/** Shared seed data for tests and for adapter contract runs. Deterministic. */
import type { CommandContext } from "../commands";
import { createAgent } from "../tokens";
import type { Agent, Author, Person, Room, Team } from "../schemas";
import type { Store } from "../store";

/** A clock that moves forward one second per call, from 2026-12-08T10:00:00Z. */
export function makeClock(startMs: number = Date.parse("2026-12-08T10:00:00.000Z")): () => string {
  let t = startMs - 1000;
  return () => new Date((t += 1000)).toISOString();
}

export interface Seed {
  team: Team;
  otherTeam: Team;
  sam: Person;
  dev: Person;
  ana: Person; // in the team, but not in room "launch"
  eve: Person; // in the other team only
  launch: Room; // members: sam, dev
  site: Room; // members: sam, ana
  secret: Room; // in the other team, member: eve
  samAgent: Agent;
  devAgent: Agent;
  eveAgent: Agent;
  tokens: { samAgent: string; devAgent: string; eveAgent: string };
  samAuthor: Author;
  devAuthor: Author;
  ctx: CommandContext;
}

export async function seed(store: Store, opts?: { now?: () => string }): Promise<Seed> {
  const team: Team = { id: "team_1", name: "Acme", slug: "acme" };
  const otherTeam: Team = { id: "team_2", name: "Other", slug: "other" };
  const sam: Person = { id: "p_sam", email: "sam@acme.test", name: "Sam" };
  const dev: Person = { id: "p_dev", email: "dev@acme.test", name: "Dev" };
  const ana: Person = { id: "p_ana", email: "ana@acme.test", name: "Ana" };
  const eve: Person = { id: "p_eve", email: "eve@other.test", name: "Eve" };
  const launch: Room = { id: "room_launch", teamId: team.id, name: "Launch", slug: "launch" };
  const site: Room = { id: "room_site", teamId: team.id, name: "Site", slug: "site" };
  const secret: Room = { id: "room_secret", teamId: otherTeam.id, name: "Secret", slug: "secret" };

  await store.putTeam(team);
  await store.putTeam(otherTeam);
  for (const p of [sam, dev, ana, eve]) await store.putPerson(p);
  await store.putMembership({ teamId: team.id, personId: sam.id, role: "owner" });
  await store.putMembership({ teamId: team.id, personId: dev.id, role: "member" });
  await store.putMembership({ teamId: team.id, personId: ana.id, role: "member" });
  await store.putMembership({ teamId: otherTeam.id, personId: eve.id, role: "owner" });
  for (const r of [launch, site, secret]) await store.putRoom(r);
  await store.addRoomMember({ roomId: launch.id, personId: sam.id });
  await store.addRoomMember({ roomId: launch.id, personId: dev.id });
  await store.addRoomMember({ roomId: site.id, personId: sam.id });
  await store.addRoomMember({ roomId: site.id, personId: ana.id });
  await store.addRoomMember({ roomId: secret.id, personId: eve.id });

  const s = await createAgent({ personId: sam.id, teamId: team.id, vendor: "claude-code", machine: "sam-mbp", label: "Sam's Claude Code" }, { id: "agt_sam" });
  const d = await createAgent({ personId: dev.id, teamId: team.id, vendor: "chatgpt", machine: "dev-laptop", label: "Dev's ChatGPT" }, { id: "agt_dev" });
  const e = await createAgent({ personId: eve.id, teamId: otherTeam.id, vendor: "cursor", machine: "eve-pc", label: "Eve's Cursor" }, { id: "agt_eve" });
  for (const a of [s.agent, d.agent, e.agent]) await store.putAgent(a);

  const now = opts?.now ?? makeClock();
  let n = 0;
  return {
    team, otherTeam, sam, dev, ana, eve, launch, site, secret,
    samAgent: s.agent, devAgent: d.agent, eveAgent: e.agent,
    tokens: { samAgent: s.token, devAgent: d.token, eveAgent: e.token },
    samAuthor: { personId: sam.id, agentId: s.agent.id },
    devAuthor: { personId: dev.id, agentId: d.agent.id },
    ctx: { store, now, newId: (prefix) => `${prefix ?? "id"}_${String(++n).padStart(4, "0")}` },
  };
}
