#!/usr/bin/env node
// Turns a capture (MP4 + pointer + caption cues from capture.mjs) into a finished help video with OpenScreen's
// agent tools (`openscreen mcp`): pointer drawn and click zooms, caption plates, 16:9 frame, export, then a small
// web encode with ffmpeg.
//
//   node video/finish.mjs <take.mp4> <out.mp4> [--title "..."] [--no-zoom]
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, rmSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const args = process.argv.slice(2);
const take = resolve(args[0] ?? "");
const out = resolve(args[1] ?? "");
const flag = (name) => args.includes(name);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
if (!args[0] || !args[1]) {
  console.error("Usage: node video/finish.mjs <take.mp4> <out.mp4> [--title ...] [--no-zoom]");
  process.exit(1);
}

// ---- a tiny MCP client over stdio ----
const server = spawn(process.env.OPENSCREEN_BIN ?? "/Applications/Openscreen.app/Contents/MacOS/Openscreen", ["mcp"], { stdio: ["pipe", "pipe", "ignore"] });
let buf = "";
let nextId = 1;
const waiting = new Map();
server.stdout.on("data", (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, i);
    buf = buf.slice(i + 1);
    if (!line.trim()) continue;
    const m = JSON.parse(line);
    const w = waiting.get(m.id);
    if (w) {
      waiting.delete(m.id);
      if (m.error) w.reject(new Error(JSON.stringify(m.error)));
      else w.resolve(m.result);
    }
  }
});
const rpc = (method, params) =>
  new Promise((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve, reject });
    server.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
async function call(name, a) {
  const r = await rpc("tools/call", { name, arguments: a });
  const text = r.content?.map((c) => c.text ?? "").join("\n") ?? "";
  if (r.isError) throw new Error(`${name}: ${text}`);
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "rooms-video", version: "1" } });
server.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

const pointer = JSON.parse(readFileSync(`${take}.pointer.json`, "utf8"));
const cues = JSON.parse(readFileSync(`${take}.captions.json`, "utf8"));
const seconds = Number(
  spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", take], { encoding: "utf8" }).stdout.trim(),
);

const created = await call("createProject", { title: opt("--title") ?? take.split("/").pop(), videoPath: take });
const projectId = created.projectId;
await call("setPointerTrack", { projectId, events: pointer.events, recordingStartedAt: 0 });
// OpenScreen plans a zoom on each click and eases it in and out (0.7 to 1 s). The take is 810 px high, so the
// zoom stays gentle (1.15x, centred, not following the pointer, so no side of the page is cut off).
const doc = await call("getCurrentDocument", { projectId });
const zooms = doc.zoomRanges ?? [];
if (process.env.DUMP_DOC) console.error(JSON.stringify(Object.keys(doc)), JSON.stringify(doc.zoomRanges).slice(0, 1500));
for (const z of zooms) {
  if (flag("--no-zoom")) await call("removeModifier", { projectId, id: z.id });
  else await call("setZoom", { projectId, zoomId: z.id, customScale: Number(opt("--zoom-scale") ?? 1.15), focusMode: "manual", focus: { cx: 0.5, cy: 0.5 } });
}
await call("setEditorSettings", {
  projectId,
  aspectRatio: "16:9",
  padding: 0,
  borderRadius: 0,
  shadowIntensity: 0,
  cursor: { show: true, size: 2.6, smoothing: 0.6, clickBounce: 1 },
});
const raw = out.replace(/\.mp4$/, ".openscreen.mp4");
await call("exportVideo", { projectId, path: raw, quality: "source", fps: 60 });
server.kill();

// Caption bands: one PNG per cue in the app's warm ink, laid under the 810p picture (1440x900 in all),
// so a caption never covers the interface. Rendered with Playwright (this ffmpeg has no text filter).
const BAND = 90;
const { chromium } = createRequire(resolve("package.json"))("@playwright/test");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: BAND } });
const font = readFileSync(process.env.CAPTION_FONT ?? "/Applications/Openscreen.app/Contents/Resources/fonts/Inter-Regular.ttf").toString("base64");
const bands = [];
for (let i = 0; i < cues.length; i++) {
  const start = cues[i].atMs / 1000;
  const end = i + 1 < cues.length ? cues[i + 1].atMs / 1000 : seconds + 1;
  if (end - start < 0.3) continue;
  const esc = cues[i].text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  await page.setContent(`<style>@font-face{font-family:C;src:url(data:font/ttf;base64,${font})}html,body{margin:0;background:#211c17}
    div{height:${BAND}px;display:flex;align-items:center;justify-content:center;font:500 32px/1.2 C;color:#f6f1e8;letter-spacing:-.01em;padding:0 60px;text-align:center}</style><div>${esc}</div>`);
  const png = `${raw}.cap${i}.png`;
  await page.screenshot({ path: png });
  bands.push({ png, start, end });
}
await browser.close();

const inputs = ["-i", raw];
for (const b of bands) inputs.push("-i", b.png);
let chain = `[0:v]scale=1440:810,pad=1440:${810 + BAND}:0:0:color=#211c17[v0]`;
bands.forEach((b, i) => {
  chain += `;[v${i}][${i + 1}:v]overlay=0:810:enable='between(t,${b.start.toFixed(2)},${b.end.toFixed(2)})'[v${i + 1}]`;
});
// Web encode: H.264, no audio, fast start, a constant 60 fps with a keyframe every 2 s (seeking stays quick).
// No "-tune stillimage": it smears motion. The caption band is still, so it costs almost nothing.
const enc = spawnSync(
  "ffmpeg",
  [
    "-y", "-loglevel", "error", ...inputs, "-filter_complex", chain, "-map", `[v${bands.length}]`, "-an",
    "-r", "60", "-fps_mode", "cfr",
    "-c:v", "libx264", "-preset", "slow", "-crf", opt("--crf") ?? "26", "-profile:v", "high", "-level", "5.0",
    "-g", "120", "-keyint_min", "120", "-sc_threshold", "0", "-bf", "2",
    "-pix_fmt", "yuv420p", "-movflags", "+faststart", out,
  ],
  { stdio: "inherit" },
);
for (const b of bands) rmSync(b.png, { force: true });
if (enc.status) process.exit(enc.status);
console.log(JSON.stringify({ projectId, out, seconds: Number(seconds.toFixed(1)), kb: Math.round(statSync(out).size / 1024) }));
