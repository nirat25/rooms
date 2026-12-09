# Help videos

Short silent help videos of the real app, recorded on a local demo team. Each video is one task, under a minute,
with a caption band under the picture so it reads with the sound off.

## Pipeline
1. Build and start a demo server on port 3300 with its own SQLite file (`.claude/launch.json` entry `video-demo`,
   or: `NEXT_DIST_DIR=.next-video npm run build`, then `NODE_ENV=production NEXT_DIST_DIR=.next-video NEXTAUTH_URL=http://localhost:3300 NEXTAUTH_SECRET=<any local value> DATABASE_URL= MOCK_AI=1 ROOMS_SQLITE_PATH=<demo.db> npx next start --port 3300`).
2. Seed the demo team: `VIDEO_BASE=http://localhost:3300 ROOMS_SQLITE_PATH=<demo.db> npx jiti video/seed.ts`.
   The demo account is in `video/demo.mjs` (test values, local only).
3. Record a take: `PLAYWRIGHT_FROM=$PWD/package.json CAPTURE_BROWSER_PATH=<chrome> node video/capture.mjs video/storyboards/<name>.mjs <take.mp4>`.
   A storyboard signs in in `prepare(page)` and drives the page in `run(s)` with `s.moveTo`, `s.click`, `s.type`,
   `s.wait` and `s.caption(text)`.
4. Finish it: `node video/finish.mjs <take.mp4> <out.mp4> --title "<title>"`. OpenScreen (`/Applications/Openscreen.app`,
   its `mcp` agent tools) draws the pointer and zooms on clicks; Playwright renders the caption bands; ffmpeg encodes.

`capture.mjs` comes from OpenScreen v2.4.0 (MIT, `LICENSE.openscreen`).
