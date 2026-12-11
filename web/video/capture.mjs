#!/usr/bin/env node
// From OpenScreen v2.4.0 (MIT, see LICENSE.openscreen), revision eb36b98b. Rooms adds `s.caption(text)`:
// caption cues go to <out.mp4>.captions.json as { atMs, text } in video time.
// Headless take of a web page for OpenScreen: a browser with no window, a screenshot loop at
// twice the display scale (so zooms stay sharp), encoded to an MP4, plus the pointer log that
// OpenScreen's setPointerTrack tool takes.
//
//   node capture.mjs <storyboard.mjs> <out.mp4>
//
// Writes <out.mp4> and <out.mp4>.pointer.json ({ recordingStartedAt: 0, events: [...] }).
// Needs Node 18+, Playwright (`playwright` or `playwright-core`, found from the working
// directory or PLAYWRIGHT_FROM), ffmpeg on the PATH (or FFMPEG), and Chrome, Edge or
// Playwright's own Chromium. CAPTURE_BROWSER picks a channel (chrome, msedge), and
// CAPTURE_BROWSER_PATH a browser executable.
//
// The storyboard module exports `url`, and optionally `viewport` ({ width, height }, default
// 1280x720), `scale` (default 2), `colorScheme` ("light" or "dark"), `async prepare(page)`
// (runs before capture starts) and `async run(s)`. `s` has `page`, `move(x, y, ms)`,
// `moveTo(selector, ms)`, `click()`, `type(text, msPerChar)` and `wait(ms)`; x and y are CSS
// pixels of the viewport. Click through `s.click()`: only `s` logs the pointer.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const fail = (message) => {
	console.error(message);
	process.exit(1);
};

const [storyboardArg, outArg] = process.argv.slice(2);
if (!storyboardArg || !outArg) fail("Usage: node capture.mjs <storyboard.mjs> <out.mp4>");

const ffmpeg = process.env.FFMPEG ?? "ffmpeg";
if (spawnSync(ffmpeg, ["-version"], { stdio: "ignore" }).error) {
	fail(
		"ffmpeg was not found. Ask the user before installing it (winget install ffmpeg, brew install ffmpeg, apt install ffmpeg), or set FFMPEG to its path.",
	);
}

function loadPlaywright() {
	const bases = [process.env.PLAYWRIGHT_FROM, join(process.cwd(), "package.json"), import.meta.url];
	for (const base of bases.filter(Boolean)) {
		for (const name of ["playwright", "playwright-core"]) {
			try {
				return createRequire(base)(name);
			} catch {
				// Not installed here: try the next one.
			}
		}
	}
	fail(
		"Playwright was not found. Ask the user before installing it (npm install --no-save playwright in the working directory), or set PLAYWRIGHT_FROM to a package.json whose project has it.",
	);
}

// Headless Chrome paints in software by default, which tops out near 30 frames a second on these pages.
// Metal (GPU) paints the room pages at a steady 60.
const GPU_ARGS = ["--use-angle=metal", "--enable-gpu-rasterization", "--ignore-gpu-blocklist"];

async function launch(chromium) {
	if (process.env.CAPTURE_BROWSER_PATH) {
		return chromium.launch({
			executablePath: process.env.CAPTURE_BROWSER_PATH,
			headless: true,
			args: ["--lang=en-US", ...GPU_ARGS],
		});
	}
	const channels = process.env.CAPTURE_BROWSER
		? [process.env.CAPTURE_BROWSER]
		: ["chrome", "msedge", undefined];
	for (const channel of channels) {
		try {
			return await chromium.launch({ channel, headless: true, args: ["--lang=en-US", ...GPU_ARGS] });
		} catch {
			// Not installed: try the next one.
		}
	}
	fail(
		"No browser could be launched. Install Chrome or Edge, or ask the user before running npx playwright install chromium; CAPTURE_BROWSER_PATH points at any Chromium-based browser.",
	);
}

const { chromium } = loadPlaywright();
const sb = await import(pathToFileURL(resolve(storyboardArg)).href);
if (!sb.url) fail("The storyboard must export `url`.");
const out = resolve(outArg);
const vp = sb.viewport ?? { width: 1280, height: 720 };
const scale = sb.scale ?? 2;
const framesDir = `${out}.frames`;
rmSync(framesDir, { recursive: true, force: true });
mkdirSync(framesDir, { recursive: true });

const browser = await launch(chromium);
const ctx = await browser.newContext({
	viewport: vp,
	deviceScaleFactor: scale,
	locale: "en-US",
	...(sb.colorScheme ? { colorScheme: sb.colorScheme } : {}),
});
const page = await ctx.newPage();
await page
	.goto(sb.url, { waitUntil: "networkidle", timeout: 60000 })
	.catch((error) => console.error(`Loading went on past the wait: ${error.message}`));
if (sb.prepare) await sb.prepare(page);

// Capture device pixels without a temporary clip scale that can shift concurrent pointer measurements.
// Two screenshot calls stay in flight at once: Chrome answers each on a paint, so one call at a time wastes
// every second paint. Answers that repeat the last picture are dropped; the earlier frame is held instead.
const cdp = await ctx.newCDPSession(page);
const frames = [];
let capturing = true;
let lastHash = "";
let taken = 0;
const grab = async () => {
	while (capturing) {
		const { data } = await Promise.race([
			cdp
				.send("Page.captureScreenshot", { format: "jpeg", quality: 90, optimizeForSpeed: true, captureBeyondViewport: false })
				.catch(() => ({ data: null })),
			new Promise((r) => setTimeout(() => r({ data: null }), 2000)), // a navigation can leave one call unanswered
		]);
		if (!data) {
			await new Promise((r) => setTimeout(r, 50));
			continue;
		}
		taken++;
		const t = Date.now();
		const hash = createHash("md5").update(data).digest("hex");
		if (hash === lastHash) continue;
		lastHash = hash;
		const f = join(framesDir, `${String(frames.length).padStart(5, "0")}.jpg`);
		writeFileSync(f, Buffer.from(data, "base64"));
		frames.push({ f, t });
	}
};
const capture = Promise.all([grab(), grab()]);

// The pointer log: where each move starts and ends, and each click. OpenScreen glides between them.
const events = [];
const cues = [];
let pos = { x: vp.width / 2, y: vp.height * 0.6 };
// Fractions of the viewport, held inside it: setPointerTrack takes 0 to 1 only, and a move aimed
// past the edge still ends at the edge on screen.
const fraction = (value, size) => Math.min(1, Math.max(0, value / size));
const log = (click = false) =>
	events.push({
		at: Date.now(),
		x: fraction(pos.x, vp.width),
		y: fraction(pos.y, vp.height),
		...(click ? { click: true } : {}),
	});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const s = {
	page,
	caption: (text) => {
		if (process.env.CAPTURE_TRACE) console.error(`[${((Date.now() - frames[0]?.t) / 1000).toFixed(1)}s] ${text}`);
		cues.push({ at: Date.now(), text });
	},
	wait: (ms) => sleep(ms),
	move: async (x, y, ms = 700) => {
		const from = { ...pos };
		const t0 = Date.now();
		log();
		// The pointer is logged on every step, so OpenScreen draws the eased path itself instead of its own glide.
		for (;;) {
			const k = Math.min(1, (Date.now() - t0) / ms);
			const e = ease(k);
			pos = { x: from.x + (x - from.x) * e, y: from.y + (y - from.y) * e };
			log();
			await page.mouse.move(pos.x, pos.y);
			if (k >= 1) break;
			await sleep(8);
		}
	},
	moveTo: async (selector, ms) => {
		const box = await page.locator(selector).first().boundingBox();
		if (!box) throw new Error(`Nothing visible matches ${selector}`);
		await s.move(box.x + box.width / 2, box.y + box.height / 2, ms);
	},
	click: async () => {
		log(true);
		await page.mouse.down();
		await sleep(70);
		await page.mouse.up();
	},
	// A fixed rhythm, slightly uneven like a hand, and the same on every run.
	type: async (text, perChar = 55) => {
		let i = 0;
		for (const ch of text) {
			await page.keyboard.type(ch);
			await sleep(perChar + ((i++ * 37) % 40));
		}
	},
};

try {
	await s.wait(400);
	log();
	if (sb.run) await sb.run(s);
	await s.wait(600);
} catch (error) {
	console.error(error);
	process.exitCode = 1;
} finally {
	capturing = false;
	await capture;
	await browser.close();
}
if (process.exitCode) process.exit(1);
if (frames.length < 2) fail("Fewer than two frames were captured.");

// Frames come only as fast as the page paints: hold each until the next, then resample to a constant 60 fps.
// yuv420p, because OpenScreen's compositor does not open 4:4:4 H.264.
const t0 = frames[0].t;
const list = frames
	.map(
		(fr, i) =>
			`file '${fr.f.replaceAll("\\", "/")}'\nduration ${(((frames[i + 1]?.t ?? fr.t + 33) - fr.t) / 1000).toFixed(4)}`,
	)
	.join("\n");
writeFileSync(
	join(framesDir, "list.txt"),
	`${list}\nfile '${frames.at(-1).f.replaceAll("\\", "/")}'\n`,
);
const encoded = spawnSync(
	ffmpeg,
	[
		"-y",
		"-loglevel",
		"error",
		"-f",
		"concat",
		"-safe",
		"0",
		"-i",
		join(framesDir, "list.txt"),
		"-vf",
		"fps=60,format=yuv420p",
		"-fps_mode",
		"cfr",
		"-c:v",
		"libx264",
		"-crf",
		"14",
		"-preset",
		"slow",
		out,
	],
	{ stdio: "inherit" },
);
if (encoded.status) process.exit(encoded.status);
rmSync(framesDir, { recursive: true, force: true });

// Video time: recordingStartedAt 0, and each `at` in milliseconds from the first frame.
const pointer = events.filter((e) => e.at >= t0).map((e) => ({ ...e, at: e.at - t0 }));
// setPointerTrack refuses an empty track: say why here, where the storyboard can be fixed.
if (pointer.length === 0) {
	fail(
		"No pointer move or click was logged after the first frame: the storyboard must move or click.",
	);
}
writeFileSync(
	`${out}.pointer.json`,
	JSON.stringify({ recordingStartedAt: 0, events: pointer }, null, 1),
);
writeFileSync(`${out}.captions.json`, JSON.stringify(cues.map((c) => ({ atMs: Math.max(0, c.at - t0), text: c.text })), null, 1));
const seconds = (frames.at(-1).t - t0) / 1000;
console.log(
	JSON.stringify({
		video: out,
		pointer: `${out}.pointer.json`,
		seconds: Number(seconds.toFixed(1)),
		changedFramesPerSec: Number((frames.length / seconds).toFixed(1)),
		screenshotsPerSec: Number((taken / seconds).toFixed(1)),
		size: `${vp.width * scale}x${vp.height * scale}`,
		clicksAtSec: pointer.filter((e) => e.click).map((e) => Number((e.at / 1000).toFixed(2))),
	}),
);
