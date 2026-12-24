import { readFile } from "node:fs/promises";
import { expect, test, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import { addTeammate, PASSWORD, createRoom, createTeam, openTeamMenu, openTeamSettings, signUp, uid } from "./helpers";
import { limit } from "./limits";

// "Your data is yours": an owner downloads the team, and an owner deletes it.

async function account(browser: Browser, name: string, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signUp(page, name, email);
  await expect(page.getByRole("heading", { name: "Create your team" })).toBeVisible();
  return page;
}

async function createToken(page: Page, team: string): Promise<string> {
  await page.goto(`/t/${team}/tokens`);
  await page.getByText("For developers").click();
  await page.getByLabel("Vendor").selectOption("claude-code");
  await page.getByLabel("Machine").fill("olive-mbp");
  await page.getByRole("button", { name: "Create token" }).click();
  const el = page.getByTestId("token-value");
  await expect(el).toBeVisible();
  return ((await el.textContent()) ?? "").trim();
}

async function postTask(request: APIRequestContext, token: string, room: string, title: string) {
  const call = (id: number, method: string, params: unknown) =>
    request.post("/api/mcp", {
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${token}` },
      data: { jsonrpc: "2.0", id, method, params },
    });
  await call(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "playwright", version: "1" } });
  const res = await call(2, "tools/call", { name: "room_post", arguments: { room, kind: "task", title } });
  expect(res.status()).toBe(200);
  expect((await res.json()).result.isError).toBeFalsy();
}

test("an owner exports the team and deletes it; a member can do neither", async ({ browser, request }) => {
  test.setTimeout(limit(180_000));
  const id = uid();
  const ownerEmail = `olive-${id}@example.com`;
  const mateEmail = `mo-${id}@example.com`;
  const teamName = `Keepers ${id}`;
  const title = `Count the boxes ${id}`;

  const owner = await account(browser, "Olive Owner", ownerEmail);
  const team = await createTeam(owner, teamName);
  await createRoom(owner, "Plans");
  const mate = await account(browser, "Mo Mate", mateEmail);
  const token = await createToken(owner, team);
  await postTask(request, token, "plans", title);

  await owner.goto(`/t/${team}`);
  const menu = await openTeamMenu(owner);
  await addTeammate(menu, mateEmail, mate);

  const settings = await openTeamSettings(owner);

  // The owner's download holds the work and none of the secrets.
  const downloading = owner.waitForEvent("download");
  await settings.getByRole("link", { name: "Download everything (JSON)" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe(`${team}-export.json`);
  const text = await readFile(await download.path(), "utf8");
  expect(JSON.parse(text).format).toBe("rooms-export");
  expect(text).toContain(title);
  expect(text).toContain(ownerEmail);
  expect(text).not.toContain(token);
  expect(text).not.toContain(PASSWORD);
  expect(text).not.toMatch(/"[^"]*(tokenHash|passwordHash|webhook|cursor|settings)[^"]*":/i);

  // A plain member sees no block and gets no file.
  await mate.goto(`/t/${team}`);
  const mateMenu = await openTeamSettings(mate);
  await expect(mateMenu.getByText("Team data")).toHaveCount(0);
  // A short page is a short panel.
  const height = async (sel: string) => (await mate.locator(sel).boundingBox())!.height;
  await mate.setViewportSize({ width: 1440, height: 900 });
  expect(await height(".st-root .rm-frame")).toBeLessThan((await height(".st-root .rs-stage")) - 40);
  await expect(mateMenu.getByRole("button", { name: "Delete this team" })).toHaveCount(0);
  expect((await mate.request.get(`/t/${team}/export.json`)).status()).toBe(404);

  // A wrong name keeps the team. Start again from a fresh page.
  await owner.goto(`/t/${team}`);
  await openTeamSettings(owner);
  // Your account first, deleting last.
  const order = await owner.locator(".st-sheet > section").evaluateAll((all) => all.map((s) => s.getAttribute("aria-label")));
  expect(order.filter((l) => l !== "People may join" && l !== "Plan")).toEqual(["Your account", "Team data", "Admin log", "Delete"]);
  await settings.getByRole("button", { name: "Delete this team" }).click();
  await expect(settings).toContainText(`This removes every room, task and decision of ${teamName}. It cannot be undone.`);
  await settings.getByRole("textbox", { name: /to confirm/ }).fill(teamName.toLowerCase());
  await settings.getByRole("button", { name: `Yes, delete ${teamName}` }).click();
  await expect(settings.getByRole("alert")).toContainText("Type the team name exactly");
  expect((await owner.request.get(`/t/${team}/export.json`)).status()).toBe(200);

  // The right name deletes it, for everyone.
  await settings.getByRole("textbox", { name: /to confirm/ }).fill(teamName);
  await settings.getByRole("button", { name: `Yes, delete ${teamName}` }).click();
  await expect(owner.getByRole("heading", { name: "Create your team" })).toBeVisible();
  expect((await owner.request.get(`/t/${team}/export.json`)).status()).toBe(404);
  await owner.goto(`/t/${team}`);
  await expect(owner.getByText(/could not be found|not found/i).first()).toBeVisible();

  // The account is still there.
  const again = await (await browser.newContext()).newPage();
  await again.goto("/signin");
  await again.getByLabel("Email").fill(ownerEmail);
  await again.getByLabel("Password").fill(PASSWORD);
  await again.getByRole("button", { name: "Sign in" }).click();
  await expect(again.getByRole("heading", { name: "Create your team" })).toBeVisible();
});
