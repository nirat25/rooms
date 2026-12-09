import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { ALL_HELP_VIDEOS, CONNECT_VIDEOS } from "../src/lib/help-videos";
import { createTeam, signUp, uid } from "./helpers";

const PUBLIC = join(__dirname, "..", "public", "help");
const MAX_BYTES = 4 * 1024 * 1024;

test("the Help page lists every video, silent, with a poster and no autoplay", async ({ page }) => {
  await page.goto("/help");
  await expect(page.getByRole("heading", { name: "Help", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Connect your AI" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Using rooms" })).toBeVisible();
  const videos = page.locator("video");
  await expect(videos).toHaveCount(ALL_HELP_VIDEOS.length);
  for (const v of ALL_HELP_VIDEOS) {
    const el = page.locator(`#${v.id} video`);
    await expect(el).toHaveAttribute("src", `/help/${v.id}.mp4`);
    await expect(el).toHaveAttribute("poster", `/help/${v.id}.jpg`);
    await expect(el).toHaveAttribute("preload", "none");
    await expect(el).toHaveAttribute("controls", "");
    await expect(el).not.toHaveAttribute("autoplay", /.*/);
    expect(await el.evaluate((e: HTMLVideoElement) => e.muted)).toBe(true);
    await expect(page.locator(`#${v.id} figcaption`)).toHaveText(v.title);
  }
});

test("every help video and poster exists and is under 4 MB, and the server serves them", async ({ request }) => {
  for (const v of ALL_HELP_VIDEOS) {
    for (const ext of ["mp4", "jpg"]) {
      const file = join(PUBLIC, `${v.id}.${ext}`);
      expect(existsSync(file), `${v.id}.${ext} is missing: run node video/render.mjs`).toBe(true);
      expect(statSync(file).size, `${v.id}.${ext} is too large`).toBeLessThan(MAX_BYTES);
    }
    const res = await request.head(`/help/${v.id}.mp4`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("video/mp4");
  }
});

test("the Connect page offers each app's video, and Help is linked from it", async ({ page }) => {
  const id = uid();
  await signUp(page, "Maya Help", `maya-help-${id}@example.com`);
  const team = await createTeam(page, `Team ${id}`);
  await page.goto(`/t/${team}/connect`);
  await expect(page.getByRole("link", { name: "Help videos" })).toHaveAttribute("href", "/help");
  for (const [vendor, clip] of Object.entries(CONNECT_VIDEOS)) {
    await page.getByRole("radio", { name: new RegExp(`^${vendor === "claude" ? "Claude\\s*Web" : vendor === "claude-code" ? "Claude Code" : vendor === "other" ? "Other" : vendor === "gemini" ? "Gemini" : vendor === "chatgpt" ? "ChatGPT" : vendor === "codex" ? "Codex" : "Cursor"}`) }).check();
    const watch = page.getByText(new RegExp(`^Watch how \\(${clip.seconds} s\\)$`));
    await expect(watch).toBeVisible();
    await watch.click();
    await expect(page.locator(`video[src="/help/${clip.id}.mp4"]`)).toBeVisible();
  }
});
