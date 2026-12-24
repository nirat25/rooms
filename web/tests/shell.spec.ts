import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { createRoom, createTeam, openChangeLook, openPeople, signUp, uid } from "./helpers";
import { limit } from "./limits";

// The room shell: hallway ring, room, views in the URL, people popover, people-only rooms.
// Set SHELL_SHOTS=1 to write screenshots to test-results/shell/.

const SHOTS = process.env.SHELL_SHOTS === "1";
async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  mkdirSync("test-results/shell", { recursive: true });
  await page.waitForTimeout(700); // let springs settle
  await page.screenshot({ path: `test-results/shell/${name}.png` });
}

const frontName = (page: Page) => page.locator('.hw-card[data-front="true"] .hw-n');

test("hallway ring, room shell, views in the URL, people popover, people-only room", async ({ page }) => {
  test.setTimeout(limit(120_000));
  const id = uid();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await signUp(page, "Sam Owner", `sam-${id}@example.com`);
  const team = await createTeam(page, `Team ${id}`);
  await expect(page.getByText("No rooms yet")).toBeVisible();

  // Create a normal room and a people-only room.
  await createRoom(page, `Launch ${id}`);
  const launchUrl = page.url();
  await page.goto(`/t/${team}`);
  await createRoom(page, `Leads ${id}`, { peopleOnly: true });
  const leadsUrl = page.url();
  // People-only room: "Humans only" once in the top bar, and no read-link form.
  await expect(page.getByRole("main").getByText("Humans only")).toHaveCount(1);
  const leadsPeople = await openPeople(page);
  await expect(leadsPeople.getByRole("checkbox", { name: /People only/ })).toBeChecked();
  await expect(leadsPeople.getByRole("button", { name: "Read links" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Create read link" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "People in this room" })).toHaveCount(0);

  // The ring shows both rooms.
  await page.goto(`/t/${team}`);
  await expect(page.locator(".hw-card")).toHaveCount(2);
  await expect(page.locator(".hw-cap")).toHaveText("1 of 2");
  const first = (await frontName(page).textContent())?.trim();
  await shot(page, "hallway-1440");
  await page.locator(".hw-stage").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".hw-cap")).toHaveText("2 of 2");
  await expect(frontName(page)).not.toHaveText(first ?? "");
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".hw-cap")).toHaveText("1 of 2");

  // List view lists both rooms.
  await page.getByRole("button", { name: "List view" }).click();
  await expect(page.getByRole("list", { name: "All rooms" }).getByRole("link")).toHaveCount(2);
  await page.getByRole("button", { name: "Ring view" }).click();
  await expect(page.locator(".hw-card")).toHaveCount(2);

  // Change icon and photo on the front card.
  await openChangeLook(page);
  const change = page.getByRole("dialog", { name: "Change icon and photo" });
  await expect(change).toBeVisible();
  await expect(change.getByRole("radio", { name: "Black" })).toBeVisible();
  await expect(change.getByRole("radio")).toHaveCount(12 + 5);
  await shot(page, "change-1440");
  await change.getByRole("radio", { name: "Black" }).click();
  await expect(page.locator('.hw-card[data-front="true"] .hw-ph')).toHaveAttribute("style", /black\.jpg/);
  await change.getByRole("button", { name: "More icons" }).click();
  await change.getByRole("radio", { name: "Compass" }).last().click();
  await expect(change.getByRole("radio", { name: "Compass" }).first()).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(change).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.hw-card[data-front="true"] .hw-ph')).toHaveAttribute("style", /black\.jpg/);

  // Walk into the front room.
  await page.getByRole("button", { name: /^Enter room/ }).click();
  await expect(page).toHaveURL(/\/t\/[^/]+\/r\/[^/]+$/);
  await expect(page.getByRole("button", { name: "All rooms" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Decisions", level: 2 })).toBeVisible();
  await shot(page, "room-decisions-1440");

  // Switch views by click and by keyboard; the view lives in the URL.
  await page.getByRole("radio", { name: /Tasks/ }).click();
  await expect(page).toHaveURL(/view=tasks/);
  await expect(page.getByRole("heading", { name: "Tasks", level: 2 })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Open/ })).toBeVisible();
  await shot(page, "room-tasks-1440");
  await page.getByRole("radio", { name: /Tasks/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/view=messages/);
  await expect(page.getByRole("heading", { name: "Messages", level: 2 })).toBeVisible();
  await shot(page, "room-messages-1440");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Messages", level: 2 })).toBeVisible();
  await expect(page.locator(".rs-root[data-ready]")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/view=tasks/);
  await expect(page.getByRole("heading", { name: "Tasks", level: 2 })).toBeVisible();

  // People popover: members and their AIs, add to room, people-only toggle, read links.
  const people = await openPeople(page);
  await expect(people.getByText("Sam Owner")).toBeVisible();
  await expect(people.getByText("No AI connected")).toBeVisible();
  await expect(people.getByRole("checkbox", { name: /People only/ })).not.toBeChecked();
  await people.getByRole("button", { name: "Read links" }).click();
  await expect(people.getByRole("button", { name: "Create read link" })).toBeVisible();
  await shot(page, "people-1440");
  // Tab stays inside the popover.
  for (let i = 0; i < 12; i++) await page.keyboard.press("Tab");
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
  // Turning people-only on hides read links.
  await people.getByRole("checkbox", { name: /People only/ }).check();
  await expect(people.getByRole("button", { name: "Read links" })).toHaveCount(0);
  await expect(page.getByRole("main").getByText("Humans only")).toHaveCount(1);
  await page.keyboard.press("Escape");

  // All rooms goes back to the hallway.
  await page.getByRole("button", { name: "All rooms" }).click();
  await expect(page).toHaveURL(new RegExp(`/t/${team}$`));
  expect([launchUrl, leadsUrl].every((u) => u.includes(`/t/${team}/r/`))).toBe(true);
  expect(errors).toEqual([]);
});

test("quick clicks between views: the last one wins, and back and forward still work", async ({ page }) => {
  const id = uid();
  await page.setViewportSize({ width: 1440, height: 900 });
  await signUp(page, "Sam Owner", `sam-${id}@example.com`);
  await createTeam(page, `Team ${id}`);
  await createRoom(page, `Launch ${id}`);
  await page.goto(`${new URL(page.url()).pathname}?view=decisions`);
  await expect(page.locator("main.rs-root")).toHaveAttribute("data-ready", "true");
  const tab = (name: string) => page.getByRole("radio", { name: new RegExp(`^${name}`) });
  const shown = page.locator("[data-view-body]:not(.rm-ghost *)"); // not the old one fading out
  const on = async (key: string, name: string) => {
    await expect(tab(name)).toBeChecked();
    await expect(shown).toHaveAttribute("data-view-body", key);
    await expect(page).toHaveURL(new RegExp(`view=${key}`));
  };
  // Every page change takes a while, as on a slow connection.
  await page.route("**/*", async (route) => {
    if (route.request().headers()["rsc"]) await new Promise((go) => setTimeout(go, 700));
    await route.fallback();
  });
  // Back to where you started before the first change has landed.
  await tab("Tasks").click();
  await expect(shown).toHaveAttribute("data-view-body", "tasks"); // at once, before the reply
  await tab("Decisions").click();
  await expect(shown).toHaveAttribute("data-view-body", "decisions");
  await page.waitForTimeout(2500); // both replies are in
  await on("decisions", "Decisions");
  // On to a third view.
  await tab("Tasks").click();
  await tab("Messages").click();
  await page.waitForTimeout(2500);
  await on("messages", "Messages");
  // One slow click, then the browser's own buttons.
  await tab("Tasks").click();
  await on("tasks", "Tasks");
  await page.goBack();
  await on("messages", "Messages");
  await page.goForward();
  await on("tasks", "Tasks");
});

test("reduced motion: the ring changes card without a spin", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const id = uid();
  await signUp(page, "Mo Reduce", `mo-${id}@example.com`);
  const team = await createTeam(page, `Calm ${id}`);
  await createRoom(page, `One ${id}`);
  await page.goto(`/t/${team}`);
  await createRoom(page, `Two ${id}`);
  await page.goto(`/t/${team}`);
  await expect(page.locator(".hw-stage[data-reduced]")).toBeVisible();
  await page.locator(".hw-stage").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".hw-cap")).toHaveText("2 of 2");
  // Straight to rest: the front card sits at its resting position straight away.
  await expect(page.locator('.hw-card[data-front="true"]')).toHaveCSS("opacity", "1");
});

test("mobile 390: hallway and room fit", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const id = uid();
  await signUp(page, "Mia Phone", `mia-${id}@example.com`);
  const team = await createTeam(page, `Small ${id}`);
  await createRoom(page, `Phone ${id}`);
  await shot(page, "room-decisions-390");
  await page.goto(`/t/${team}`);
  await expect(page.getByRole("button", { name: /^Enter room/ })).toBeVisible();
  await shot(page, "hallway-390");
  const scrolls = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(scrolls).toBe(false);
  await page.getByRole("button", { name: "Filter rooms" }).click();
  await expect(page.getByRole("searchbox", { name: "Filter rooms" }).or(page.getByPlaceholder("Filter rooms"))).toBeVisible();
});
