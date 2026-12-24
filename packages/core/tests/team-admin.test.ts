import { describe, expect, it } from "vitest";
import {
  MemoryStore,
  authenticateAgentToken,
  authenticateOAuthAccessToken,
  commands,
  exchangeAuthCode,
  issueAuthCode,
  pkceChallenge,
  refreshTokens,
  registerClient,
  removeTeamMember,
} from "../src";
import { seed } from "../src/testing/fixtures";

const T0 = "2026-12-08T10:00:00.000Z";
const RESOURCE = "https://rooms.test/api/mcp";
const REDIRECT = "https://claude.ai/api/mcp/auth_callback";
const VERIFIER = "v".repeat(64);

async function setup() {
  const store = new MemoryStore();
  return { store, s: await seed(store) };
}

describe("removeTeamMember", () => {
  it("takes away membership, rooms and agents, and keeps their items", async () => {
    const { store, s } = await setup();
    const posted = await commands.postItem(s.ctx, s.launch.id, s.devAuthor, { kind: "task", title: "Dev's task" });
    expect(posted.ok).toBe(true);
    expect((await authenticateAgentToken(store, s.tokens.devAgent)).ok).toBe(true);
    expect((await removeTeamMember(store, { teamId: s.team.id, personId: s.dev.id, at: T0 })).ok).toBe(true);
    expect((await authenticateAgentToken(store, s.tokens.devAgent)).ok).toBe(false);
    expect(await store.getMembership(s.team.id, s.dev.id)).toBeNull();
    expect(await store.isRoomMember(s.launch.id, s.dev.id)).toBe(false);
    expect((await store.listAgents({ personId: s.dev.id, teamId: s.team.id })).every((a) => a.revokedAt === T0)).toBe(true);
    expect((await store.listItems(s.launch.id)).map((i) => i.kind)).toContain("task");
    expect((await store.listAgents({ personId: s.sam.id }))[0]?.revokedAt).toBeUndefined();
  });

  it("kills their OAuth tokens, also after they are added again", async () => {
    const { store, s } = await setup();
    const client = await registerClient(store, { client_name: "Claude", redirect_uris: [REDIRECT] }, T0);
    if (!client.ok) throw new Error(client.description);
    const code = await issueAuthCode(
      store,
      { clientId: client.value.id, redirectUri: REDIRECT, codeChallenge: await pkceChallenge(VERIFIER), resource: RESOURCE, personId: s.dev.id, teamId: s.team.id },
      T0,
    );
    if (!code.ok) throw new Error(code.description);
    const tokens = await exchangeAuthCode(store, { code: code.value, clientId: client.value.id, redirectUri: REDIRECT, codeVerifier: VERIFIER }, T0);
    if (!tokens.ok) throw new Error(tokens.description);
    expect((await authenticateOAuthAccessToken(store, tokens.value.access_token, RESOURCE, T0)).ok).toBe(true);

    await removeTeamMember(store, { teamId: s.team.id, personId: s.dev.id, at: T0 });
    await store.putMembership({ teamId: s.team.id, personId: s.dev.id, role: "member" });
    expect((await store.listOAuthGrants({ personId: s.dev.id })).every((g) => g.revokedAt === T0)).toBe(true);
    expect((await authenticateOAuthAccessToken(store, tokens.value.access_token, RESOURCE, T0)).ok).toBe(false);
    expect((await refreshTokens(store, { refreshToken: tokens.value.refresh_token, clientId: client.value.id }, T0)).ok).toBe(false);
  });

  it("refuses to remove the last owner", async () => {
    const { store, s } = await setup();
    const r = await removeTeamMember(store, { teamId: s.team.id, personId: s.sam.id, at: T0 });
    expect(r).toMatchObject({ ok: false, code: "forbidden" });
    expect(await store.getMembership(s.team.id, s.sam.id)).not.toBeNull();
    expect((await store.listAgents({ personId: s.sam.id }))[0]?.revokedAt).toBeUndefined();

    await store.putMembership({ teamId: s.team.id, personId: s.dev.id, role: "owner" });
    expect((await removeTeamMember(store, { teamId: s.team.id, personId: s.sam.id, at: T0 })).ok).toBe(true);
  });

  it("says so when the person is not in the team", async () => {
    const { store, s } = await setup();
    expect(await removeTeamMember(store, { teamId: s.team.id, personId: s.eve.id, at: T0 })).toMatchObject({ ok: false, code: "not_found" });
  });
});
