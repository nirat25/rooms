# Proun Room, round 2

Open `index.html` (needs network for the fonts and Three.js). Query flags: `?clean=1` hides the switcher and Replay, `?theme=dark`, `?hold=1` leaves the room before the wedge plays. Hash: `#room=onboarding`, `#hallway`.

## Governing idea
El Lissitzky's Proun Room as a physical diorama. A team is a hallway; each project is a doorway into a cutaway room. In a room you see the decisions wall, the board wall and the timeline floor together, with the people standing on the floor. Facing a surface turns it into a full-screen flat page.

## Render path
- The overview and hallway are one Three.js scene (0.187.0, pinned through an import map from jsDelivr; core plus `RoomEnvironment` only). Orthographic camera at a true isometric angle (45 deg azimuth, 35.264 deg elevation).
- Flat pages (Decisions, Board, People, Timeline) are plain HTML on one paper tone. They cross-fade in once the camera reaches the straight-on pose.
- Render on demand: the loop runs only during a tween, damping, the wedge, hover lift or an arrival. It idles at zero cost. Pixel ratio is capped at 2.
- No WebGL, or the CDN fails: the Room tab hides and the flat pages work alone.
- Shadows: `PCFShadowMap` with a soft radius. Three.js 0.187 removed `PCFSoftShadowMap` and falls back to `PCFShadowMap` with a warning, so we ask for that directly.
- Weight: `index.html` is about 82 KB, no images. Three.js loads from the CDN. Textures are canvases drawn at 2x (about 45 of them, the largest is the 2600x2400 floor). One 4096 shadow map.
- Measured: 60 fps (vsync cap) during a room-to-room walk on Apple M5 Max via headless Chrome with Metal. About 24 fps on software GL (SwiftShader), which is the worst case.

## Scene
- Room: back wall (Decisions), left wall (Board), floor (Timeline), all thick plaster slabs with real standing items: D-1 and D-2 beams, evidence plates (3 support on the left of D-1, 2 against on the right), task cards, people slabs.
- People are freestanding slabs on the floor. A solid disc with two initials in a calm tone (blue, green, ochre, violet) sits on top; plinths in front carry their AIs ("Claude on maya-air"). Names appear in text beside every disc; the disc never carries identity alone.
- Red appears only on the wedge, the failing number plus the "Reopen proposed" plane, and the "Needs a look" mark on the Pro launch door.
- Hallway: four rooms in order. Each has a black door frame with its name on the lintel and a plate with open counts and the last signature. Pro launch is the detailed room; the others are shells (name and goal on the back wall, a few beams and cards).

## Red wedge (plays once about 1 s after load, and on Replay)
An extruded red triangle rises from the C-1 marker on the floor and drives into the D-1 beam. The beam is two extruded pieces with a zigzag break; they swing apart about the bottom of the crack. The "Reopen proposed 4.6% vs 4%" plane grows out. Black hairline boxes run square to the wall grid (up from the crack, along the top channel, across the corner seam, down to the card) and reach T-3, T-4 and D-2, which tip a few degrees off their walls. T-1, T-2, T-5, T-6 and T-7 stay still. Afterwards the wedge's tail retracts to a short embedded stub.

## Navigation
- Drag to orbit (limited arc, damped), wheel or pinch to zoom, arrow keys orbit. Hover lifts a surface slightly. Click a wall or a person for its page. The hallway view also zooms with the wheel.
- The view control tweens the camera about 800 ms to a straight-on pose. Esc, the "Room" link or the Room tab returns; Esc in the room goes out to the hallway; "Hallway" in the top-left breadcrumb does the same.
- Walking between rooms is one move: out through the open front, along the hallway at eye height, in through the next door (1.7 to 2.4 s, sine ease, no cuts). Other rooms and doors rise as you step out and sink as you step in. Triggers: the room menu (top-left room name), `[` and `]`, clicking a door in the hallway, browser back and forward (the hash follows the walk).
- Reduced motion: camera moves snap, the wedge appears in its end state, no orbit inertia, room changes cross-fade the canvas.
- Phone (390 px): the flat pages only, plus a small tappable isometric thumbnail of the room in the header (tap a wall for its page).

## Debug handle: `window.__proun`
`go(view,{room,instant})`, `replay()`, `wedge(t)` (scrub the sequence, 0 to 3.4 s), `scrub(from,to,t)` (camera mid-tween, for example `scrub('overview','decisions',.5)`), `walk(fromId,toId,t)` (mid-walk, t 0 to 1; `'hallway'` is a valid id), `orbit(az,el,zoom)`, `enter(id)`, `hallway()`, `stats()` (frame times of the last tween), `ready` (promise after the first frame).

## Cheap and expensive changes
- Cheap: label text and wording, colours and tone variables (CSS variables are read when the scene builds), disc tones, short labels (`SHORT_*`), the sample data, pose numbers for the camera views, wedge timing and angles, hallway room order.
- Expensive: geometry (new object types, wall layout; each wall item needs a new canvas texture, coordinates and shadow checks), the camera model (orbit limits, tween planning, spline keys for the walk), lighting and shadows (changes the look of every surface and the shadow map cost), the wall-grid link routing, the shell rooms if they should become real rooms.

## Known gaps
- The sample data names no AI for agreements or the evidence post. Agreement lines use each person's main AI (Maya Claude, Dev ChatGPT, Sam Cursor, Lena Gemini) and the evidence uses Lena's Gemini (she posted all five). These are assumptions.
- Non-Pro rooms have shell pages only (goal, counts, last signature).
- Tablet widths use the desktop layout without tuning. The hallway text is small at full view; zoom with the wheel.
- Not tested on a real touch device; pinch is implemented with pointer events only.
