// Prints the accessibility tree of a page of the demo server (to write role-based storyboards).  node video/probe.mjs <path> [view]
import { createRequire } from "node:module";
import { VIDEO_BASE, signIn, viewport } from "./storyboards/lib.mjs";
const { chromium } = createRequire(process.cwd() + "/package.json")("@playwright/test");
const b = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
const page = await b.newPage({ viewport });
await page.goto(`${VIDEO_BASE}/signin`);
await signIn(page);
await page.goto(`${VIDEO_BASE}${process.argv[2]}`, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
if (process.argv[3]) await page.screenshot({ path: process.argv[3] });
console.log(await page.locator("body").ariaSnapshot());
await b.close();
