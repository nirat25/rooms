import { expect, test, type APIRequestContext, type BrowserContext, type Page, type Locator } from "@playwright/test";
import { createRoom, createTeam, signUp, uid } from "./helpers";
import { limit } from "./limits";

const SHOTS = process.env.CONNECT_SHOTS === "1";
let rpcId = 1;

async function rpc(request: APIRequestContext, token: string, method: string, params?: unknown) {
  const res = await request.post("/api/mcp", {
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${token}`,
    },
    data: { jsonrpc: "2.0", id: rpcId++, method, ...(params ? { params } : {}) },
  });
  const text = await res.text();
  return { status: res.status(), body: text ? JSON.parse(text) : null };
}

const APPS: { name: string; value: string; steps: RegExp[] }[] = [
  { name: "ChatGPT", value: "chatgpt", steps: [/open Plugins/, /Paste the address/, /Allow/] },
  { name: "Claude", value: "claude", steps: [/open Customize, then Connectors/, /Add custom connector/, /Allow/] },
  { name: "Claude Code", value: "claude-code", steps: [/claude mcp add --transport http rooms/, /type \/mcp/, /Allow/] },
  { name: "Codex", value: "codex", steps: [/codex mcp add rooms --url/, /codex mcp login rooms/, /Allow/] },
  { name: "Cursor", value: "cursor", steps: [/~\/\.cursor\/mcp\.json/, /"url"/, /Restart Cursor/] },
  { name: "Gemini CLI", value: "gemini", steps: [/gemini mcp add --transport http rooms/, /\/mcp auth rooms/, /Allow/] },
  { name: "Other", value: "other", steps: [/custom connector/, /Paste the address/, /Allow/] },
];

async function shots(page: Page, name: string) {
  if (!SHOTS) return;
  for (const [w, h] of [
    [1440, 1000],
    [390, 844],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await page.screenshot({ path: `test-results/connect/${name}-${w}.png`, fullPage: false });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
}

async function readClipboard(page: Page): Promise<string> {
  return page.evaluate(() => navigator.clipboard.readText());
}

async function setup(browser: import("@playwright/test").Browser) {
  const id = uid();
  const ctx: BrowserContext = await browser.newContext();
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
  const page = await ctx.newPage();
  await signUp(page, "Maya Owner", `maya-${id}@example.com`);
  const team = await createTeam(page, `Team ${id}`);
  const roomSlug = `launch-${id}`;
  await createRoom(page, `Launch ${id}`);
  await expect(page).toHaveURL(new RegExp(`/r/${roomSlug}$`));
  return { id, ctx, page, team, roomSlug };
}

test("main path: copy the address, every app shows 3 steps, no jargon above the developer fold", async ({ browser }) => {
  test.setTimeout(limit(90_000));
  const { ctx, page, team } = await setup(browser);
  await page.goto(`/t/${team}/connect`);
  await expect(page.getByRole("heading", { name: "Connect your AI in 3 steps" })).toBeVisible();

  const address = ((await page.getByTestId("address").textContent()) ?? "").trim();
  expect(address).toMatch(/\/api\/mcp$/);
  await page.getByRole("button", { name: "Copy address" }).click();
  await expect(page.getByRole("button", { name: "Copy address" })).toContainText("Copied");
  expect(await readClipboard(page)).toBe(address);

  for (const app of APPS) {
    await page.locator(`input[name="ai"][value="${app.value}"]`).check();
    await expect(page.getByRole("heading", { name: `Add it to ${app.name}` })).toBeVisible();
    const items = page.getByTestId("app-steps").locator("> li");
    await expect(items).toHaveCount(3);
    for (let i = 0; i < 3; i++) await expect(items.nth(i)).toContainText(app.steps[i]);
    await expect(page.getByRole("note")).not.toBeEmpty();
    if (app.name === "Claude" || app.name === "ChatGPT") await shots(page, `main-${app.value}`);
  }

  // The address appears inside the command steps.
  await page.locator('input[name="ai"][value="codex"]').check();
  await expect(page.getByTestId("app-steps")).toContainText(address);

  // Plain words above the developer fold.
  const text = await page.locator("article").evaluate((el) => {
    const clone = el.cloneNode(true) as HTMLElement;
    clone.querySelector('[data-testid="dev-fold"]')?.remove();
    return clone.innerText;
  });
  for (const word of ["MCP", "OAuth", "token", "Token", "JSON"]) expect(text, word).not.toContain(word);

  // Team rules fold: room-scoped rules copy cleanly.
  await page.getByTestId("rules-fold").getByText("Give your AI team rules (optional)").click();
  const rulesText = (await page.getByTestId("agent-rules").textContent()) ?? "";
  expect(rulesText).toContain("room_brief");
  expect(rulesText).toContain("room_task");
  await page.getByRole("button", { name: "Copy AI rules" }).click();
  expect(await readClipboard(page)).toBe(rulesText);

  await ctx.close();
});

test("the Connected check turns on when an AI appears", async ({ browser }) => {
  test.setTimeout(limit(90_000));
  const { ctx, page, team } = await setup(browser);
  await page.goto(`/t/${team}/connect`);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByTestId("connected")).toHaveCount(0);
  await expect(page.getByText("This page watches for your AI")).toBeVisible();

  // Another tab creates an agent through the developer form; the first page was open before it existed.
  const other = await ctx.newPage();
  await other.goto(`/t/${team}/tokens`);
  await other.getByText("For developers").click();
  await other.getByLabel("Vendor").selectOption("chatgpt");
  await other.getByLabel("Machine").fill("Maya's phone");
  await other.getByRole("button", { name: "Create token" }).click();
  await expect(other.getByTestId("token-value")).toBeVisible();

  const ok = page.getByTestId("connected");
  await expect(ok).toContainText("Connected.", { timeout: 20_000 });
  // The waiting row became the connected AI in place; with reduced motion nothing in it moves, it only fades.
  const status = page.getByRole("region", { name: "Connection check" });
  await expect(status).toHaveAttribute("data-on");
  await expect(status.getByText("This page watches for your AI")).toHaveCount(0);
  await expect(ok).toHaveCSS("animation-name", "cn-fade");
  await expect(ok).toContainText("can now read and post in your rooms");
  await expect(ok).toContainText("What is waiting for me in Rooms?");
  // The answer is the first thing on screen; the steps are folded behind one button.
  await expect(status).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId("address")).toBeHidden();
  await shots(page, "connected");
  const more = page.getByRole("button", { name: "Connect another AI" });
  await more.click();
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByTestId("address")).toBeVisible();
  await ctx.close();
});

test("fallbacks: a room link and a room brief", async ({ browser, request }) => {
  test.setTimeout(limit(120_000));
  const { id, ctx, page, team, roomSlug } = await setup(browser);

  // A token, to put an open task in the room.
  await page.goto(`/t/${team}/tokens`);
  await page.getByText("For developers").click();
  await page.getByLabel("Vendor").selectOption("claude-code");
  await page.getByLabel("Machine").fill("maya-box");
  await page.getByRole("button", { name: "Create token" }).click();
  const token = ((await page.getByTestId("token-value").textContent()) ?? "").trim();
  const title = `Draft the launch email ${id}`;
  const init = await rpc(request, token, "initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "playwright", version: "1" },
  });
  expect(init.status).toBe(200);
  const post = await rpc(request, token, "tools/call", { name: "room_post", arguments: { room: roomSlug, kind: "task", title } });
  expect(post.body.result.isError, JSON.stringify(post.body)).toBeFalsy();

  await page.goto(`/t/${team}/connect`);
  const fold = page.getByTestId("fallbacks");
  await expect(fold.getByText("Share a room link")).toBeHidden();
  await fold.getByText("If your app has no connectors").click();

  // Room link: created for the picked room, shown, copied; it opens the read-only page.
  await expect(fold.getByLabel("Room").first()).toHaveValue(roomSlug);
  await fold.getByRole("button", { name: "Create room link" }).click();
  const link = ((await page.getByTestId("read-link-url").textContent()) ?? "").trim();
  expect(link).toMatch(/\/r\/rooms_read_|\/r\//);
  await page.getByRole("button", { name: "Copy room link" }).click();
  expect(await readClipboard(page)).toBe(link);
  const read = await request.get(new URL(link).pathname + "?format=md");
  expect(read.status()).toBe(200);
  expect(await read.text()).toContain(title);

  // Room brief: copied, with the room's open items.
  await fold.getByRole("button", { name: "Copy room brief" }).click();
  await expect(page.getByTestId("brief-copied")).toBeVisible();
  const brief = await readClipboard(page);
  expect(brief).toContain(`Launch ${id}`);
  expect(brief).toContain(title);
  await shots(page, "fallbacks");
  await ctx.close();
});

test("developer path: token shown once with config; listed with Disconnect; disconnecting stops calls", async ({ browser, request }) => {
  test.setTimeout(limit(120_000));
  const { ctx, page, team, roomSlug } = await setup(browser);
  await page.goto(`/t/${team}/connect`);
  await page.getByTestId("dev-fold").getByText("For developers").click();

  const tokens: Record<string, string> = {};
  for (const v of [
    { label: "Claude Code", value: "claude-code", contains: /claude mcp add --transport http rooms/ },
    { label: "Codex", value: "codex", contains: /\[mcp_servers\.rooms\]/ },
    { label: "Cursor", value: "cursor", contains: /"mcpServers"/ },
    { label: "Gemini", value: "gemini", contains: /"httpUrl"/ },
    { label: "Claude", value: "claude", contains: /mcp-remote/ },
  ]) {
    await page.goto(`/t/${team}/connect`);
    await page.getByTestId("dev-fold").getByText("For developers").click();
    await page.getByLabel("AI", { exact: true }).selectOption(v.value);
    await page.getByLabel("Machine name").fill(`Maya's ${v.label} box`);
    await page.getByRole("button", { name: "Create a token" }).click();
    const token = ((await page.getByTestId("token-value").textContent()) ?? "").trim();
    expect(token).toMatch(/^rooms_agent_/);
    tokens[v.label] = token;
    const config = (await page.getByTestId("config-text").textContent()) ?? "";
    expect(config).toContain("/api/mcp");
    expect(config).toContain(token);
    expect(config).toMatch(v.contains);
    if (v.label === "Claude Code") await shots(page, "developer");
  }

  const init = await rpc(request, tokens["Claude Code"], "initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "playwright", version: "1" },
  });
  expect(init.status).toBe(200);
  const post = await rpc(request, tokens["Claude Code"], "tools/call", { name: "room_message", arguments: { room: roomSlug, body: "hello" } });
  expect(post.body.result.isError, JSON.stringify(post.body)).toBeFalsy();

  await page.goto(`/t/${team}/tokens`);
  await expect(page.getByRole("link", { name: "Connect another AI" })).toHaveAttribute("href", `/t/${team}/connect`);
  const row = page.locator("li", { hasText: "Claude Code on Maya's Claude Code box" });
  await expect(row).toContainText(/created \d{1,2} [A-Z][a-z]{2}/);
  await expect(row).toContainText(/Not used yet|Used/);

  expect((await rpc(request, tokens["Claude Code"], "tools/list")).status).toBe(200);
  await row.getByRole("button", { name: /Disconnect/ }).click();
  // Disconnect takes a second step, in place.
  await row.getByRole("button", { name: "Disconnect this AI" }).click();
  await expect(row).toContainText("disconnected");
  expect((await rpc(request, tokens["Claude Code"], "tools/list")).status).toBe(401);
  await ctx.close();
});

test("connect: nothing overlaps in the header or over the copied text, and Disconnect keeps its place", async ({ page }) => {
  const id = uid();
  await signUp(page, "Sam Owner", `sam-${id}@example.com`);
  const team = await createTeam(page, `Team ${id}`);
  const apart = async (a: Locator, b: Locator) => {
    const [x, y] = [(await a.boundingBox())!, (await b.boundingBox())!];
    return x.x + x.width <= y.x + 0.5 || y.x + y.width <= x.x + 0.5 || x.y + x.height <= y.y + 0.5 || y.y + y.height <= x.y + 0.5;
  };
  await page.goto(`/t/${team}/connect`);
  const title = page.getByRole("heading", { name: "Connect your AI in 3 steps" });
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const link of ["Help videos", "Your connected AIs"]) expect(await apart(title, page.getByRole("link", { name: link }))).toBe(true);
    expect(await apart(page.getByTestId("address"), page.getByRole("button", { name: "Copy address" }))).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/t/${team}/tokens`);
  await expect(page.locator(".rs-crumb").getByRole("link")).toBeVisible();
  await page.getByText("For developers").click();
  await page.getByLabel("Vendor").selectOption("cursor");
  await page.getByLabel("Machine").fill("laptop");
  await page.getByRole("button", { name: "Create token" }).click();
  const opener = page.getByRole("button", { name: "Disconnect Cursor on laptop" });
  const before = (await opener.boundingBox())!;
  await opener.click();
  await expect(page.getByRole("button", { name: "Disconnect this AI" })).toBeVisible();
  const after = (await opener.boundingBox())!;
  expect(Math.abs(after.x - before.x)).toBeLessThan(2);
  expect(Math.abs(after.y - before.y)).toBeLessThan(2);
});
