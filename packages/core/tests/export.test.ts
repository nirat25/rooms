import { describe, expect, it } from "vitest";
import * as commands from "../src/commands";
import { MemoryStore, buildTeamExport, createReadLink, sha256Hex } from "../src";
import { seed } from "../src/testing/fixtures";

const T = "2026-12-08T10:00:00.000Z";

describe("buildTeamExport", () => {
  it("holds the team's rooms, items and members, and no secret", async () => {
    const store = new MemoryStore();
    const s = await seed(store);
    const task = await commands.postItem(s.ctx, s.launch.id, s.samAuthor, { kind: "task", title: "Ship the export" });
    if (!task.ok) throw new Error(task.errors.join("; "));

    const passwordHash = "scrypt$secret-password-hash";
    const webhook = "https://hooks.slack.com/services/T000/B000/secretpath";
    const { readLink, token: readToken } = await createReadLink({ roomId: s.launch.id, createdByPersonId: s.sam.id, createdAt: T });
    const inviteHash = await sha256Hex("invite-token");
    const codeHash = await sha256Hex("auth-code");
    const oauthHash = await sha256Hex("oauth-token");
    await store.setPasswordHash(s.sam.id, passwordHash);
    await store.setSetting(`webhook:${s.launch.id}`, webhook);
    await store.putReadLink(readLink);
    await store.setReadCursor(s.launch.id, s.samAgent.id, 1);
    await store.putTeamInvite({ teamId: s.team.id, email: "new@x.test", tokenHash: inviteHash, id: "inv_1", roomIds: [s.launch.id], invitedByPersonId: s.sam.id, createdAt: T });
    await store.putOAuthGrant({ id: "grant_secret", clientId: "client_secret", personId: s.sam.id, teamId: s.team.id, agentId: s.samAgent.id, resource: "https://rooms.test/api/mcp", scope: "rooms", createdAt: T });
    await store.putAuthCode({ hash: codeHash, clientId: "client_secret", redirectUri: "https://ai.test/cb", codeChallenge: "challenge-secret", resource: "https://rooms.test/api/mcp", personId: s.sam.id, teamId: s.team.id, scope: "rooms", grantId: "grant_secret", expiresAt: T });
    await store.putOAuthToken({ hash: oauthHash, kind: "access", grantId: "grant_secret", expiresAt: T });

    const members = [];
    for (const m of await store.listMemberships({ teamId: s.team.id })) {
      const p = (await store.getPerson(m.personId))!;
      // A caller may pass whole records: only name, email and role go into the file.
      members.push({ ...p, role: m.role, passwordHash: await store.getPasswordHash(p.id) });
    }
    const room = (await store.getRoom(s.launch.id))!;
    const data = buildTeamExport({
      team: s.team,
      members,
      rooms: [{ room, items: await store.listItems(room.id), links: await store.listLinks(room.id) }],
      exportedAt: T,
      exportedBy: { ...s.sam },
    });
    const text = JSON.stringify(data);

    expect(data.format).toBe("rooms-export");
    expect(data.version).toBe(1);
    expect(data.members.map((m) => m.email).sort()).toEqual(["ana@acme.test", "dev@acme.test", "sam@acme.test"]);
    // Items name people by id: the file must let a reader join the two.
    expect(data.members.map((m) => m.id)).toContain(s.sam.id);
    expect(data.roomsLeftOut).toBe(0);
    expect(data.formerMembers).toEqual([]);
    expect(text).toContain("Ship the export");
    const secrets = [
      passwordHash, webhook, readToken, readLink.tokenHash, inviteHash, codeHash, oauthHash,
      s.tokens.samAgent, s.tokens.devAgent, s.samAgent.tokenHash, s.devAgent.tokenHash,
      "grant_secret", "client_secret", "challenge-secret",
    ];
    for (const secret of secrets) expect(text).not.toContain(secret);
    // Keys only: a word like "cursor" may appear as a value a person typed.
    expect(text).not.toMatch(/"[^"]*(tokenHash|passwordHash|webhook|cursor|settings)[^"]*":/i);
  });
});
