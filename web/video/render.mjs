#!/usr/bin/env node
// Re-records and re-finishes every help video, end to end, on a throwaway demo server and SQLite file.
//
//   cd web && node video/render.mjs [--build] [--only connect,tasks] [--port 3411]
//
// Steps: (optional) build the app into .next-video; start the demo server on a fresh SQLite file; seed the demo
// team; for each storyboard restore the seeded database, record a take, finish it with OpenScreen, and write
// public/help/<name>.mp4 plus a poster <name>.jpg. Needs Google Chrome, ffmpeg and /Applications/Openscreen.app.
// Never touches a real database: DATABASE_URL is cleared and the store is a SQLite file in the work folder.
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const PORT = opt("--port", process.env.VIDEO_PORT ?? "3411");
const BASE = `http://localhost:${PORT}`;
const WORK = resolve(opt("--work", process.env.VIDEO_WORK ?? join(tmpdir(), "rooms-video")));
const OUT = resolve(opt("--out", "public/help"));
const CHROME = process.env.CAPTURE_BROWSER_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const only = opt("--only")?.split(",");
const DB = join(WORK, "demo.db");
const SEEDED = join(WORK, "seeded.db");
// A SQLite file is the main file plus its WAL and shared-memory files; copy them together.
const copyDb = (from, to) => ["", "-wal", "-shm"].forEach((x) => (existsSync(from + x) ? copyFileSync(from + x, to + x) : rmSync(to + x, { force: true })));

// The seven help videos, in the order the Help page lists them. Each has a storyboard of the same name.
const all = ["connect", "hallway", "messages", "tasks", "decisions", "people", "share"];
const names = only ?? all;
// Second of the video that makes the poster (the picture people should see before pressing play).
const POSTER_AT = { connect: 1.5, hallway: 4, messages: 4, tasks: 5, decisions: 5, people: 4, share: 6 };

const env = {
  ...process.env,
  VIDEO_BASE: BASE,
  ROOMS_SQLITE_PATH: DB,
  DATABASE_URL: "",
  STEPS_JSON: join(WORK, "steps.json"),
  PLAYWRIGHT_FROM: resolve("package.json"),
  CAPTURE_BROWSER_PATH: CHROME,
  CHROMIUM_EXECUTABLE_PATH: CHROME,
};
const run = (cmd, a, o = {}) => {
  const r = spawnSync(cmd, a, { stdio: "inherit", env, ...o });
  if (r.status) throw new Error(`${cmd} ${a.join(" ")} failed (${r.status})`);
};

let server = null;
async function start() {
  server = spawn("npx", ["next", "start", "--port", PORT], {
    stdio: "ignore",
    env: { ...env, NODE_ENV: "production", NEXT_DIST_DIR: ".next-video", NEXTAUTH_URL: BASE, NEXTAUTH_SECRET: "local-video-secret", MOCK_AI: "1" },
    detached: true,
  });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${BASE}/signin`)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("The demo server did not start. Run with --build if .next-video is missing.");
}
async function stop() {
  if (!server) return;
  try {
    process.kill(-server.pid);
  } catch {
    /* already gone */
  }
  server = null;
  await new Promise((r) => setTimeout(r, 800));
}
const dropDb = () => ["", "-wal", "-shm"].forEach((x) => rmSync(DB + x, { force: true }));

rmSync(WORK, { recursive: true, force: true });
mkdirSync(WORK, { recursive: true });
mkdirSync(OUT, { recursive: true });
process.on("exit", () => {
  try {
    if (server) process.kill(-server.pid);
  } catch {
    /* ignore */
  }
});

if (args.includes("--build")) run("npm", ["run", "build"], { env: { ...env, NEXT_DIST_DIR: ".next-video" } });
if (!existsSync(".next-video")) throw new Error("No .next-video build. Run with --build.");

await start();
run("npx", ["jiti", "video/seed.ts"]);
await stop(); // flushes the SQLite file
copyDb(DB, SEEDED);
writeFileSync(env.STEPS_JSON, spawnSync("npx", ["jiti", "video/dump-steps.ts"], { env, encoding: "utf8" }).stdout);

const report = [];
for (const name of names) {
  console.log(`\n== ${name}`);
  dropDb();
  copyDb(SEEDED, DB);
  await start();
  const take = join(WORK, `${name}.take.mp4`);
  // A take that stalls is stopped after 4 minutes and tried again on a fresh database.
  for (let attempt = 1; ; attempt++) {
    const r = spawnSync("node", ["video/capture.mjs", `video/storyboards/${name}.mjs`, take], { stdio: "inherit", env, timeout: 240_000, killSignal: "SIGKILL" });
    await stop();
    if (!r.status && !r.error && !r.signal) break;
    if (attempt >= 3) throw new Error(`${name}: the take failed ${attempt} times`);
    console.log(`${name}: attempt ${attempt} failed, trying again`);
    spawnSync("pkill", ["-f", "Google Chrome.*--remote-debugging-pipe.*playwright"]);
    dropDb();
    copyDb(SEEDED, DB);
    await start();
  }
  const out = join(OUT, `${name}.mp4`);
  run("node", ["video/finish.mjs", take, out, "--title", name]);
  rmSync(out.replace(/\.mp4$/, ".openscreen.mp4"), { force: true }); // OpenScreen's full-quality export
  // Poster: the picture (without the caption band), a few seconds in, 960 px wide.
  run("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(POSTER_AT[name] ?? 3), "-i", out, "-frames:v", "1", "-vf", "crop=1440:810:0:0,scale=960:-1", "-q:v", "4", join(OUT, `${name}.jpg`)]);
  const seconds = Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out], { encoding: "utf8" }).stdout);
  report.push({ name, seconds: Number(seconds.toFixed(1)), kb: Math.round(statSync(out).size / 1024) });
}
console.log("\n" + JSON.stringify(report, null, 1));
