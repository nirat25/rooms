#!/usr/bin/env node
// Dry run of a storyboard: no recording, no waiting. Checks every selector and step fast.
//   node video/dry.mjs video/storyboards/<name>.mjs [--shots <dir>]
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = createRequire(resolve("package.json"))("@playwright/test");
const sb = await import(pathToFileURL(resolve(process.argv[2])).href);
const shots = process.argv.includes("--shots") ? process.argv[process.argv.indexOf("--shots") + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });
const vp = sb.viewport ?? { width: 1280, height: 720 };
const browser = await chromium.launch({ executablePath: process.env.CAPTURE_BROWSER_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
const ctx = await browser.newContext({ viewport: vp, locale: "en-US" });
const page = await ctx.newPage();
await page.goto(sb.url, { waitUntil: "networkidle" });
if (sb.prepare) await sb.prepare(page);
let n = 0;
const s = {
  page,
  caption: async (t) => {
    console.log("CAPTION", t);
    if (shots) await page.screenshot({ path: `${shots}/${String(n++).padStart(2, "0")}.png` }).catch(() => {});
  },
  wait: (ms) => page.waitForTimeout(Math.min(ms, 120)),
  move: (x, y) => page.mouse.move(x, y),
  moveTo: async (sel) => {
    const b = await page.locator(sel).first().boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  },
  click: async () => {
    await page.mouse.down();
    await page.mouse.up();
  },
  type: (text) => page.keyboard.type(text),
};
try {
  await sb.run(s);
  console.log("OK");
} catch (e) {
  console.error("FAILED", e.message.split("\n").slice(0, 6).join("\n"));
  if (shots) await page.screenshot({ path: `${shots}/fail.png` });
  process.exitCode = 1;
}
await browser.close();
