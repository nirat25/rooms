import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { ALL_HELP_VIDEOS, CONNECT_VIDEO } from "../src/lib/help-videos";
import { createTeam, signUp, uid } from "./helpers";

const PUBLIC = join(__dirname, "..", "public", "help");
const MAX_BYTES = 4 * 1024 * 1024;

test("the Help page lists every video, silent, with a poster and no autoplay", async ({ page }) => {
  await page.goto("/help");
  await expect(page.getByRole("heading", { name: "Help", level: 1 })).toBeVisible();
  // One index line per video, each a jump link to its clip.
  const index = page.getByRole("navigation", { name: "Videos" });
  await expect(index.getByRole("link")).toHaveCount(ALL_HELP_VIDEOS.length);
  await expect(index.getByRole("link", { name: "Connect your AI" })).toHaveAttribute("href", "#connect");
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

test("the Connect page offers the one connect video for every app, and Help is linked from it", async ({ page }) => {
  const id = uid();
  await signUp(page, "Maya Help", `maya-help-${id}@example.com`);
  const team = await createTeam(page, `Team ${id}`);
  await page.goto(`/t/${team}/connect`);
  await expect(page.getByRole("link", { name: "Help videos" })).toHaveAttribute("href", "/help");
  for (const [i, app] of [/^ChatGPT/, /^Claude\s*Web/, /^Claude Code/, /^Codex/, /^Cursor/, /^Gemini/, /^Other/].entries()) {
    await page.getByRole("radio", { name: app }).check();
    const watch = page.getByText(new RegExp(`^Watch how \\(${CONNECT_VIDEO.seconds} s\\)$`));
    await expect(watch).toBeVisible();
    // One video for every app: it stays open when another app is picked.
    if (i === 0) await watch.click();
    await expect(page.locator(`video[src="/help/${CONNECT_VIDEO.id}.mp4"]`)).toBeVisible();
  }
});
