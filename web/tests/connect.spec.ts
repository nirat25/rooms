import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { createRoom, createTeam, signUp, uid } from "./helpers";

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

const VENDORS: { name: string; value: string; label: string; contains: RegExp; limit?: RegExp }[] = [
  { name: "ChatGPT", value: "chatgpt", label: "ChatGPT", contains: /\[mcp_servers\.rooms\]/, limit: /cannot send a token/ },
  { name: "Claude", value: "claude", label: "Claude", contains: /mcp-remote/, limit: /Claude on the web cannot send a token/ },
  { name: "Claude Code", value: "claude-code", label: "Claude Code", contains: /claude mcp add --transport http rooms/ },
  { name: "Codex", value: "codex", label: "Codex", contains: /\[mcp_servers\.rooms\]/ },
  { name: "Cursor", value: "cursor", label: "Cursor", contains: /"mcpServers"/ },
  { name: "Gemini CLI", value: "gemini", label: "Gemini", contains: /"httpUrl"/ },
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

test("every AI gets its setup text; the check turns Connected after a call; revoking stops calls", async ({ browser, request }) => {
  test.setTimeout(150_000);
  const id = uid();
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signUp(page, "Maya Owner", `maya-${id}@example.com`);
  const team = await createTeam(page, `Team ${id}`);
  await createRoom(page, `Launch ${id}`);
  const roomSlug = `launch-${id}`;
  await expect(page).toHaveURL(new RegExp(`/r/${roomSlug}$`));

  // Entry points: the empty room and the team menu both lead to Connect.
  await page.getByRole("button", { name: /Show who is in this room/ }).click();
  await expect(page.getByRole("link", { name: "Connect yours" })).toHaveAttribute("href", `/t/${team}/connect`);
  await page.goto(`/t/${team}`);
  await page.getByRole("button", { name: "Team", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Team" }).getByRole("link", { name: "Connect your AI" })).toBeVisible();

  const tokens: Record<string, string> = {};
  for (const v of VENDORS) {
    await page.goto(`/t/${team}/connect`);
    await expect(page.getByRole("heading", { name: "Connect your AI" })).toBeVisible();
    await page.locator(`input[name="ai"][value="${v.value}"]`).check();
    const machine = `Maya's ${v.name} box`;
    await page.getByLabel("Machine name").fill(machine);
    if (v.name === "Claude Code") await shots(page, "1-2-pick-and-name");
    await page.getByRole("button", { name: "Create a token" }).click();
    const token = ((await page.getByTestId("token-value").textContent()) ?? "").trim();
    expect(token).toMatch(/^rooms_agent_/);
    tokens[v.name] = token;
    const config = (await page.getByTestId("config-text").textContent()) ?? "";
    expect(config).toContain("/api/mcp");
    expect(config).toContain(token);
    expect(config).toMatch(v.contains);
    if (v.limit) await expect(page.getByRole("note")).toContainText(v.limit);
    else await expect(page.getByRole("note")).toHaveCount(0);
    if (v.name === "ChatGPT" || v.name === "Claude Code") await shots(page, `3-config-${v.name.replace(" ", "-").toLowerCase()}`);
    // Step 4 waits until the AI makes a call.
    await expect(page.getByText("Waiting for your AI")).toBeVisible();
    await expect(page.getByTestId("connected")).toHaveCount(0);

    if (v.name === "Claude Code") {
      const init = await rpc(request, token, "initialize", {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "playwright", version: "1" },
      });
      expect(init.status).toBe(200);
      const post = await rpc(request, token, "tools/call", {
        name: "room_message",
        arguments: { room: roomSlug, body: "hello from my AI" },
      });
      expect(post.status).toBe(200);
      expect(post.body.result.isError, JSON.stringify(post.body)).toBeFalsy();
      await expect(page.getByTestId("connected")).toHaveText(`Connected: Claude Code on ${machine}`, { timeout: 15_000 });
      await shots(page, "4-connected");
    }
  }

  // The tokens page lists AI, machine and created date, and links back to Connect.
  await page.goto(`/t/${team}/tokens`);
  await expect(page.getByRole("link", { name: "Connect another AI" })).toHaveAttribute("href", `/t/${team}/connect`);
  const row = page.locator("li", { hasText: "Maya's Claude Code box" });
  await expect(row).toContainText(/created \d{4}-\d{2}-\d{2}/);

  // Revoking the token stops MCP calls.
  const ok = await rpc(request, tokens["Claude Code"], "tools/list");
  expect(ok.status).toBe(200);
  await row.getByRole("button", { name: /Revoke/ }).click();
  await expect(row).toContainText("revoked");
  const after = await rpc(request, tokens["Claude Code"], "tools/list");
  expect(after.status).toBe(401);
});
