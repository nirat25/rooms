import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { PASSWORD, createRoom, createTeam, signUp, uid } from "./helpers";
import { limit } from "./limits";

/** A scripted OAuth client: it does what an AI app does, step by step. */
/** Where the client waits for the browser, as a desktop AI app does: a real listener on this machine. Faking the reply in the browser does not work in every Chromium. */
let REDIRECT = "";
const landed: string[] = [];
const listener = createServer((req, res) => {
  if (req.url?.startsWith("/callback")) landed.push(new URL(req.url, REDIRECT).href);
  res.writeHead(200, { "content-type": "text/plain" }).end("app callback");
});
test.beforeAll(async () => {
  await new Promise<void>((ready) => listener.listen(0, "127.0.0.1", ready));
  REDIRECT = `http://127.0.0.1:${(listener.address() as AddressInfo).port}/callback`;
});
test.afterAll(() => {
  listener.closeAllConnections();
  listener.close();
});
const form = (o: Record<string, string>) => new URLSearchParams(o).toString();
const FORM = { "content-type": "application/x-www-form-urlencoded" };
let rpcId = 1;

function pkce() {
  const verifier = randomBytes(48).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
}

async function rpc(request: APIRequestContext, token: string | null, method: string, params?: unknown) {
  const res = await request.post("/api/mcp", {
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    data: { jsonrpc: "2.0", id: rpcId++, method, ...(params ? { params } : {}) },
  });
  const text = await res.text();
  return { status: res.status(), headers: res.headers(), body: text ? JSON.parse(text) : null };
}

/** Where the browser was sent after the consent step: the latest arrival. */
function captureRedirect(): { url: URL } {
  landed.length = 0;
  return {
    get url() {
      const last = landed.at(-1);
      if (!last) throw new Error("no redirect captured");
      return new URL(last);
    },
  };
}

async function register(request: APIRequestContext, name = "Claude", redirect = REDIRECT) {
  const res = await request.post("/oauth/register", { data: { client_name: name, redirect_uris: [redirect], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" } });
  expect(res.status()).toBe(201);
  return (await res.json()).client_id as string;
}

function authorizeUrl(clientId: string, challenge: string, extra: Record<string, string> = {}) {
  return `/oauth/authorize?${form({ response_type: "code", client_id: clientId, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: "S256", state: "st-123", ...extra })}`;
}

async function personContext(browser: import("@playwright/test").Browser, name: string, email: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signUp(page, name, email);
  return { ctx, page };
}

async function signedOutPageSignIn(page: Page, email: string) {
  await expect(page.getByRole("heading", { name: "Sign in to Rooms to continue" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("a scripted client signs in with Rooms: discovery, PKCE, consent, signed post, refresh, revoke", async ({ browser, request, baseURL }) => {
  test.setTimeout(limit(150_000));
  const id = uid();
  const email = `maya-${id}@example.com`;
  const { ctx: owner, page } = await personContext(browser, "Maya Owner", email);
  const team = await createTeam(page, `Team ${id}`);
  await createRoom(page, `Launch ${id}`);
  await page.goto(`/t/${team}`);
  await createRoom(page, `Secret ${id}`, { peopleOnly: true });
  const resource = `${baseURL}/api/mcp`;

  // 1. Discovery from a 401.
  const first = await rpc(request, null, "tools/list");
  expect(first.status).toBe(401);
  const challenge = first.headers["www-authenticate"]!;
  const metaUrl = /resource_metadata="([^"]+)"/.exec(challenge)![1]!;
  expect(metaUrl).toBe(`${baseURL}/.well-known/oauth-protected-resource`);
  expect(challenge).toContain('scope="rooms"');
  const pr = await (await request.get(metaUrl)).json();
  expect(pr.resource).toBe(resource);
  const suffixed = await (await request.get("/.well-known/oauth-protected-resource/api/mcp")).json();
  expect(suffixed.resource).toBe(resource);
  const asUrl = pr.authorization_servers[0] as string;
  const as = await (await request.get(`${asUrl}/.well-known/oauth-authorization-server`)).json();
  expect(as.code_challenge_methods_supported).toEqual(["S256"]);
  expect(as.registration_endpoint).toBe(`${baseURL}/oauth/register`);
  expect(as.client_id_metadata_document_supported).toBe(true);
  // CORS preflight on the machine endpoints.
  const pre = await request.fetch("/oauth/token", { method: "OPTIONS" });
  expect(pre.status()).toBe(204);
  expect(pre.headers()["access-control-allow-origin"]).toBe("*");

  // 2. Register, then authorize with PKCE. The person is signed out: sign in inside the flow, then Allow.
  const clientId = await register(request, "Claude");
  const { verifier, challenge: codeChallenge } = pkce();
  const guest = await browser.newContext();
  const gp = await guest.newPage();
  const cb = captureRedirect();
  const consentPage = await gp.goto(authorizeUrl(clientId, codeChallenge, { resource }));
  // The consent page may never load inside another site's frame.
  expect(consentPage?.headers()["x-frame-options"]).toBe("DENY");
  expect(consentPage?.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  await signedOutPageSignIn(gp, email);
  await expect(gp.getByRole("heading", { name: /^Let Claude use your rooms at Team .*\?$/ })).toBeVisible();
  await expect(gp.getByText("runs on this computer")).toBeVisible(); // a local app has no home site to compare
  await expect(gp.getByRole("link", { name: "Connected apps" })).toHaveAttribute("href", /\/t\/.+\/tokens$/);
  await expect(gp.getByText("an app on this computer")).toBeVisible();
  await expect(gp.getByText("It cannot see people-only rooms.")).toBeVisible();
  await gp.getByRole("button", { name: "Allow" }).click();
  await expect.poll(() => gp.url()).toContain(REDIRECT);
  const back = cb.url;
  expect(back.searchParams.get("state")).toBe("st-123");
  expect(back.searchParams.get("iss")).toBe(baseURL);
  const code = back.searchParams.get("code")!;
  expect(code).toMatch(/^rooms_oac_/);

  // 3. Token exchange: wrong verifier and wrong redirect fail; the right request works once.
  const tokenReq = (o: Record<string, string>) => request.post("/oauth/token", { headers: FORM, data: form({ client_id: clientId, ...o }) });
  const wrong = await tokenReq({ grant_type: "authorization_code", code, redirect_uri: REDIRECT, code_verifier: pkce().verifier, resource });
  expect(wrong.status()).toBe(400);
  expect((await wrong.json()).error).toBe("invalid_grant");
  const tok = await tokenReq({ grant_type: "authorization_code", code, redirect_uri: REDIRECT, code_verifier: verifier, resource });
  expect(tok.status()).toBe(200);
  expect(tok.headers()["cache-control"]).toBe("no-store");
  const t1 = await tok.json();
  expect(t1).toMatchObject({ token_type: "Bearer", expires_in: 3600, scope: "rooms" });

  // A used code fails, and it takes the tokens it produced with it.
  const replay = await tokenReq({ grant_type: "authorization_code", code, redirect_uri: REDIRECT, code_verifier: verifier });
  expect(replay.status()).toBe(400);
  expect((await rpc(request, t1.access_token, "tools/list")).status).toBe(401);

  // 4. Sign in again for a working grant. (The reuse above revoked the first one.)
  const { verifier: v2, challenge: c2 } = pkce();
  await gp.goto(authorizeUrl(clientId, c2, { resource }));
  await gp.getByRole("button", { name: "Allow" }).click();
  await expect.poll(() => gp.url()).toContain(REDIRECT);
  const code2 = cb.url.searchParams.get("code")!;
  const t2 = await (await tokenReq({ grant_type: "authorization_code", code: code2, redirect_uri: REDIRECT, code_verifier: v2, resource })).json();

  // 5. tools/list and a signed post. The people-only room stays invisible.
  const list = await rpc(request, t2.access_token, "tools/list");
  expect(list.status).toBe(200);
  expect(list.body.result.tools.map((x: { name: string }) => x.name)).toContain("room_post");
  const rooms = await rpc(request, t2.access_token, "tools/call", { name: "room_list", arguments: {} });
  const roomText = JSON.stringify(rooms.body.result);
  expect(roomText).toContain(`launch-${id}`);
  expect(roomText).not.toContain(`secret-${id}`);
  const hidden = await rpc(request, t2.access_token, "tools/call", { name: "room_brief", arguments: { room: `secret-${id}` } });
  expect(hidden.body.result.isError).toBe(true);
  const post = await rpc(request, t2.access_token, "tools/call", { name: "room_post", arguments: { room: `launch-${id}`, kind: "task", title: "Posted through Sign in with Rooms" } });
  expect(post.body.result.isError, JSON.stringify(post.body)).toBeFalsy();

  // The tokens page shows the connection under the app's name; the room shows the post signed with the app.
  await page.goto(`/t/${team}/tokens`);
  const row = page.locator("li", { hasText: "Claude" }).first();
  await expect(row).toContainText("connected");
  const brief = await rpc(request, t2.access_token, "tools/call", { name: "room_brief", arguments: { room: `launch-${id}` } });
  expect(JSON.stringify(brief.body.result)).toContain("Posted through Sign in with Rooms");

  // 6. Refresh rotates; the old refresh token is dead; reusing it revokes the grant.
  const refreshed = await tokenReq({ grant_type: "refresh_token", refresh_token: t2.refresh_token, resource });
  expect(refreshed.status()).toBe(200);
  const t3 = await refreshed.json();
  expect(t3.refresh_token).not.toBe(t2.refresh_token);
  expect((await rpc(request, t3.access_token, "tools/list")).status).toBe(200);
  const reuse = await tokenReq({ grant_type: "refresh_token", refresh_token: t2.refresh_token });
  expect(reuse.status()).toBe(400);
  expect((await rpc(request, t3.access_token, "tools/list")).status).toBe(401);

  // 7. A fresh grant, then Disconnect on the tokens page makes the next call 401.
  const { verifier: v4, challenge: c4 } = pkce();
  await gp.goto(authorizeUrl(clientId, c4, { resource }));
  await gp.getByRole("button", { name: "Allow" }).click();
  await expect.poll(() => gp.url()).toContain(REDIRECT);
  const t4 = await (await tokenReq({ grant_type: "authorization_code", code: cb.url.searchParams.get("code")!, redirect_uri: REDIRECT, code_verifier: v4 })).json();
  expect((await rpc(request, t4.access_token, "tools/list")).status).toBe(200);
  await page.goto(`/t/${team}/tokens`);
  const live = page.locator("li", { hasText: "Claude" }).filter({ has: page.getByRole("button", { name: /Disconnect/ }) }).first();
  await live.getByRole("button", { name: /Disconnect/ }).click();
  await page.getByRole("button", { name: "Disconnect this AI" }).click();
  await expect(page.locator("li", { hasText: "disconnected" }).first()).toBeVisible();
  expect((await rpc(request, t4.access_token, "tools/list")).status).toBe(401);
  const dead = await tokenReq({ grant_type: "refresh_token", refresh_token: t4.refresh_token });
  expect(dead.status()).toBe(400);

  await guest.close();
  await owner.close();
});

test("authorize refuses unsafe requests and never redirects to an unverified address", async ({ browser, request, baseURL }) => {
  test.setTimeout(limit(90_000));
  const id = uid();
  const { ctx, page } = await personContext(browser, "Ivy Owner", `ivy-${id}@example.com`);
  await createTeam(page, `Team ${id}`);
  const clientId = await register(request, "Claude");
  const { challenge } = pkce();
  const resource = `${baseURL}/api/mcp`;

  // Unregistered redirect URI, unknown client: a page, never a redirect.
  for (const bad of [{ redirect_uri: "https://evil.example/cb" }, { redirect_uri: `${REDIRECT}/../x` }, { client_id: "oc_unknown" }] as Record<string, string>[]) {
    await page.goto(authorizeUrl(clientId, challenge, { resource, ...bad }));
    await expect(page.getByRole("heading", { name: "This sign-in link does not work" })).toBeVisible();
    expect(new URL(page.url()).origin).toBe(baseURL);
  }

  // PKCE problems go back to the verified redirect URI with an error and the state.
  const seen = landed;
  for (const [extra, error] of [
    [{ code_challenge: "" }, "invalid_request"],
    [{ code_challenge_method: "plain" }, "invalid_request"],
    [{ resource: "https://other.example/api/mcp" }, "invalid_target"],
    [{ response_type: "token" }, "unsupported_response_type"],
  ] as const) {
    seen.length = 0;
    const q = form({ ...{ response_type: "code", client_id: clientId, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: "S256", state: "keep", resource }, ...extra });
    const cleaned = q.replace(/&code_challenge=(?=&|$)/, "");
    await page.goto(`/oauth/authorize?${cleaned}`).catch(() => {});
    await expect.poll(() => seen.length).toBeGreaterThan(0);
    const u = new URL(seen[0]!);
    expect(u.searchParams.get("error")).toBe(error);
    expect(u.searchParams.get("state")).toBe("keep");
    expect(u.searchParams.get("iss")).toBe(baseURL);
    expect(u.searchParams.has("code")).toBe(false);
  }

  // Cancel returns access_denied and no code.
  seen.length = 0;
  await page.goto(authorizeUrl(clientId, challenge, { resource }));
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect.poll(() => seen.length).toBeGreaterThan(0);
  expect(new URL(seen[0]!).searchParams.get("error")).toBe("access_denied");
  expect(new URL(seen[0]!).searchParams.has("code")).toBe(false);

  // Registration refuses unsafe redirect URIs and secrets.
  for (const data of [
    { redirect_uris: ["javascript:alert(1)"] },
    { redirect_uris: ["http://evil.example/cb"] },
    { redirect_uris: ["https://a.example/cb#frag"] },
    { redirect_uris: ["https://a.example/cb"], token_endpoint_auth_method: "client_secret_basic" },
  ]) {
    const r = await request.post("/oauth/register", { data });
    expect(r.status()).toBe(400);
  }
  await ctx.close();
});

test("the consent post is protected: no session, no CSRF token, foreign origin, wrong team", async ({ browser, request, baseURL }) => {
  test.setTimeout(limit(90_000));
  const id = uid();
  const { ctx, page } = await personContext(browser, "Noor Owner", `noor-${id}@example.com`);
  await createTeam(page, `Team ${id}`);
  const other = await personContext(browser, "Omar Other", `omar-${id}@example.com`);
  const otherTeam = await createTeam(other.page, `Other ${id}`);
  const otherTeamRow = await other.page.evaluate(() => document.location.pathname);
  expect(otherTeamRow).toContain(otherTeam);
  const clientId = await register(request, "Claude");
  const { challenge } = pkce();
  const resource = `${baseURL}/api/mcp`;
  const fields = { response_type: "code", client_id: clientId, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: "S256", state: "st-123", resource };

  // Read the real form (with its CSRF token and team id) as Noor.
  await page.goto(authorizeUrl(clientId, challenge, { resource }));
  const csrf = await page.locator('input[name="csrf"]').inputValue();
  const teamId = await page.locator('input[name="team"]').inputValue();
  const post = (ctxRequest: APIRequestContext, data: Record<string, string>, headers: Record<string, string> = { origin: baseURL! }) =>
    ctxRequest.post("/oauth/consent", { headers: { ...FORM, ...headers }, data: form(data), maxRedirects: 0 });

  // Allowed: the same post with everything right redirects with a code (control).
  const good = await post(ctx.request, { ...fields, csrf, team: teamId, decision: "allow" });
  expect(good.status()).toBe(303);
  expect(good.headers()["location"]).toContain("code=rooms_oac_");

  // No session.
  const anon = await post(request, { ...fields, csrf, team: teamId, decision: "allow" });
  expect(anon.status()).toBe(401);
  // No CSRF token, a forged one, and a token from another request.
  expect((await post(ctx.request, { ...fields, team: teamId, decision: "allow" })).status()).toBe(403);
  expect((await post(ctx.request, { ...fields, csrf: "1.forged", team: teamId, decision: "allow" })).status()).toBe(403);
  expect((await post(ctx.request, { ...fields, state: "changed", csrf, team: teamId, decision: "allow" })).status()).toBe(403);
  // A token minted for Noor is useless to another signed-in person.
  expect((await post(other.ctx.request, { ...fields, csrf, team: teamId, decision: "allow" })).status()).toBe(403);
  // A foreign or missing Origin.
  expect((await post(ctx.request, { ...fields, csrf, team: teamId, decision: "allow" }, { origin: "https://evil.example" })).status()).toBe(403);
  expect((await post(ctx.request, { ...fields, csrf, team: teamId, decision: "allow" }, {})).status()).toBe(403);
  // A team the person is not in: take Omar's valid token and team id for a request Noor can read.
  await other.page.goto(authorizeUrl(clientId, challenge, { resource }));
  const omarCsrf = await other.page.locator('input[name="csrf"]').inputValue();
  const omarTeam = await other.page.locator('input[name="team"]').inputValue();
  const noorWithOmarTeam = await post(ctx.request, { ...fields, csrf, team: omarTeam, decision: "allow" });
  expect(noorWithOmarTeam.status()).toBe(403);
  expect(omarCsrf.length).toBeGreaterThan(10);
  // A redirect URI that differs from the registered one cannot be slipped into the post.
  const swapped = await post(ctx.request, { ...fields, redirect_uri: "https://evil.example/cb", csrf, team: teamId, decision: "allow" });
  expect(swapped.status()).toBe(400);
  expect(swapped.headers()["location"]).toBeUndefined();

  await ctx.close();
  await other.ctx.close();
});

test("a token issued for another team cannot read this team's rooms", async ({ browser, request, baseURL }) => {
  test.setTimeout(limit(120_000));
  const id = uid();
  const a = await personContext(browser, "Ada Owner", `ada-${id}@example.com`);
  const teamA = await createTeam(a.page, `Alpha ${id}`);
  await createRoom(a.page, `Alpha room ${id}`);
  const b = await personContext(browser, "Bo Owner", `bo-${id}@example.com`);
  await createTeam(b.page, `Beta ${id}`);
  await createRoom(b.page, `Beta room ${id}`);
  const resource = `${baseURL}/api/mcp`;
  const clientId = await register(request, "ChatGPT");
  const { verifier, challenge } = pkce();
  await b.page.goto(authorizeUrl(clientId, challenge, { resource }));
  await b.page.getByRole("button", { name: "Allow" }).click();
  await expect.poll(() => b.page.url()).toContain(REDIRECT);
  const code = new URL(b.page.url()).searchParams.get("code")!;
  const t = await (await request.post("/oauth/token", { headers: FORM, data: form({ client_id: clientId, grant_type: "authorization_code", code, redirect_uri: REDIRECT, code_verifier: verifier }) })).json();
  const list = JSON.stringify((await rpc(request, t.access_token, "tools/call", { name: "room_list", arguments: {} })).body.result);
  expect(list).toContain(`beta-room-${id}`);
  expect(list).not.toContain(`alpha-room-${id}`);
  const peek = await rpc(request, t.access_token, "tools/call", { name: "room_brief", arguments: { room: `alpha-room-${id}` } });
  expect(peek.body.result.isError).toBe(true);
  expect(teamA).toBeTruthy();
  await a.ctx.close();
  await b.ctx.close();
});

test("an app address that opens nothing leaves Allow and Cancel working", async ({ browser, request }) => {
  const id = uid();
  const { ctx, page } = await personContext(browser, "Maya Owner", `maya-${id}@example.com`);
  await createTeam(page, `Team ${id}`);
  const redirect = "rooms-test-app://back";
  const clientId = await register(request, "Some editor", redirect);
  const challenge = createHash("sha256").update("v".repeat(43)).digest("base64url");
  await page.goto(authorizeUrl(clientId, challenge, { redirect_uri: redirect }));
  const allow = page.getByRole("button", { name: "Allow" });
  await expect(allow).toBeVisible();
  // The answer never unloads the page, as when the person dismisses the browser's "Open the app?" prompt.
  await page.route("**/oauth/authorize/**", (r) => (r.request().method() === "POST" ? r.fulfill({ status: 204 }) : r.continue()));
  await page.route("**/oauth/authorize", (r) => (r.request().method() === "POST" ? r.fulfill({ status: 204 }) : r.continue()));
  await allow.click();
  await expect(allow).toHaveAttribute("data-pending");
  await expect(allow).not.toHaveAttribute("data-pending", { timeout: 10_000 });
  await expect(page.getByRole("button", { name: "Cancel" })).not.toHaveAttribute("aria-disabled");
  await ctx.close();
});
