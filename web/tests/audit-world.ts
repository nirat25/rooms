import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { createTeam, signUp, uid } from "./helpers";
import { seedTeam, type Seeded } from "./seed-team";

export type World = { ctx: BrowserContext; page: Page; team: string; email: string; id: string; seeded: Seeded };

/** A signed-in owner of one seeded team (see seed-team.ts). Returns null when the suite runs on Postgres. */
export async function auditWorld(browser: Browser): Promise<World | null> {
  const id = uid();
  const email = `maya-${id}@example.com`;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await signUp(page, "Maya Okafor", email);
  const team = await createTeam(page, "Acme Studio");
  const seeded = await seedTeam(team, email);
  if (!seeded) {
    await ctx.close();
    return null;
  }
  return { ctx, page, team, email, id, seeded };
}

/** Wait until the hallway or the room has hydrated and its springs have settled. */
export async function settle(page: Page, kind: "room" | "hall" | "plain" = "plain") {
  if (kind === "room") await expect(page.locator(".rs-root[data-ready]")).toBeVisible();
  if (kind === "hall") await expect(page.locator(".hw-root[data-ready]")).toBeVisible();
  await page.waitForTimeout(kind === "plain" ? 300 : 800);
}

/** A PKCE challenge is any 43-character base64url string; this is the RFC 7636 example. */
export const CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

/** Registers an app (DCR) that returns to `redirect`, and returns the authorization URL for it. */
export async function consentUrl(page: Page, redirect = "https://claude.ai/api/mcp/auth_callback", name = "Claude"): Promise<string> {
  const res = await page.request.post("/oauth/register", {
    data: { client_name: name, redirect_uris: [redirect], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" },
  });
  expect(res.status()).toBe(201);
  const clientId = (await res.json()).client_id as string;
  const q = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: redirect, code_challenge: CHALLENGE, code_challenge_method: "S256", state: "review" });
  return `/oauth/authorize?${q}`;
}
