# Help videos

Seven short silent help videos of the real app, recorded on a local demo team. Each has one job and runs 20 to 50 s.
A caption band sits under the picture, so each reads with the sound off.

| id | job |
| --- | --- |
| `connect` | Copy the address, pick an app, add it, Allow, Connected; a second AI; where to see and disconnect |
| `hallway` | Open, create and find a room |
| `messages` | Read, post, search, jump to a date |
| `tasks` | Claim a task, mark it done |
| `decisions` | The case (options, evidence), your stance, keep or reopen |
| `people` | Who is in a room and their AIs, add a teammate, people-only rooms |
| `share` | Read link and room brief, for an AI that cannot connect |

## Make them all
```
cd web
node video/render.mjs --build        # builds into .next-video, then records and finishes all seven
node video/render.mjs --only tasks   # one video, no build
```
Output goes to `public/help/<id>.mp4` and `<id>.jpg` (the poster). The script starts its own demo server on a throwaway
SQLite file, seeds the demo team (`video/seed.ts`, account in `video/demo.mjs`: test values, local only), restores the
seeded file before every take, and never touches a real database.

## One take by hand
1. Build and start a demo server: `NEXT_DIST_DIR=.next-video npm run build`, then `NODE_ENV=production NEXT_DIST_DIR=.next-video NEXTAUTH_URL=http://localhost:3411 NEXTAUTH_SECRET=<any local value> DATABASE_URL= MOCK_AI=1 ROOMS_SQLITE_PATH=<demo.db> npx next start --port 3411`.
2. Seed it: `VIDEO_BASE=http://localhost:3411 ROOMS_SQLITE_PATH=<demo.db> npx jiti video/seed.ts`; write the step list with `npx jiti video/dump-steps.ts > <steps.json>` and set `STEPS_JSON`.
3. Record: `PLAYWRIGHT_FROM=$PWD/package.json CAPTURE_BROWSER_PATH=<chrome> VIDEO_BASE=http://localhost:3411 node video/capture.mjs video/storyboards/<id>.mjs <take.mp4>`.
4. Finish: `node video/finish.mjs <take.mp4> <out.mp4> --title <id>`. OpenScreen (`/Applications/Openscreen.app`, its `mcp` agent tools) draws the pointer and eases the zooms; Playwright renders the caption bands; ffmpeg encodes.

Storyboards live in `video/storyboards/`: one `<id>.mjs` per video, all built from `flows.mjs` (the flows) and `lib.mjs`
(pointer, scroll and card helpers). Select by role and visible text. A storyboard drives the page with `s.moveTo`,
`s.click`, `s.type`, `s.wait` and `s.caption(text)`. `node video/dry.mjs video/storyboards/<id>.mjs --shots <dir>` runs
one fast with no recording, to check every selector.

## Why they are smooth (and how to keep them so)
- **Constant 60 fps, 1440x900.** The picture is the app at 1440x810 with no scaling, plus a 90 px caption band. Headless
  Chrome paints this size at 60 fps with the GPU on (`--use-angle=metal`, set in `capture.mjs`). Twice the pixels
  (1920x1080) paints at 30, and software painting (Chrome's headless default) at 20 to 30.
- **Two screenshots in flight.** `capture.mjs` keeps two `Page.captureScreenshot` calls open, drops repeats, and holds
  each frame until the next one; ffmpeg then resamples to a constant 60 fps (`-fps_mode cfr`).
- **The pointer path is logged on every step** (8 ms), eased in and out, so OpenScreen draws the path itself.
- **Scrolls are eased glides** (`glide` in `lib.mjs`, one step per animation frame), never jumps or mouse-wheel bursts.
- **Zooms** are OpenScreen's own eased moves (0.7 to 1 s), kept gentle (1.15x, centred) so text stays sharp and no side is cut off (`--zoom-scale`).
- **Encode:** H.264 high, CRF 26, no `-tune stillimage` (it smears motion), a keyframe every 2 s, fast start.
- The pages show the live address (`https://rooms.niratpatel.com`) instead of the local demo address: `liveAddress`
  in `lib.mjs` swaps the text in the picture only.
- App animations that the app itself draws below 60 fps (for example a task moving between groups, which waits on the
  server) stay at the app's own rate. Check a new take with the stutter numbers below.

## Checking smoothness
`ffprobe -select_streams v -show_entries stream=r_frame_rate,nb_frames,duration <file>` must say `60/1` and
`duration * 60 = nb_frames`. For motion, compare each frame with the one before (960x540 grey, pixels that moved by more
than 10 levels): a freeze of one or more identical frames between two frames of real motion is a stutter.

`capture.mjs` comes from OpenScreen v2.4.0 (MIT, `LICENSE.openscreen`).
