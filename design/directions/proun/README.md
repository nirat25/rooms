# Proun Room

Open `index.html` (add `?clean=1` to hide the switcher and Replay, `?theme=dark` to force dark). It reads everything from `window.ROOM`.

## Governing idea
Sources: El Lissitzky's Proun Room (1923) and Constructivist spatial composition (planes, beams, one decisive diagonal). The room is literally a room. You see three surfaces at once and step up to one to work on it. Decisions are on the back wall, tasks on the right wall, the timeline runs across the floor toward you. Overview is home; each surface becomes a flat, fully readable page when you face it.

## Spatial model
- Overview: a real CSS 3D box (`perspective`, `transform-style: preserve-3d`), cutaway (no ceiling, no left wall, open front). Each surface has one flat tone, no gradients.
  - Back wall: D-1 and D-2 as long black beams. D-1 carries a red plane ("Reopen proposed, 4.6% vs 4%"). Text is refs and short labels only.
  - Right wall: tasks as planes in three bands. Open is outlined, claimed is black, done is grey.
  - Floor: the timeline as a procession of forms along a lane, newest nearest the viewer. Glyphs: circle = message, bar = decision, square = everything else.
- Typed links are physical: thin lines run through the room from D-1 to T-3 (implements), T-4 (derived from) and D-2 (derived from). The red diagonal draws over those same paths. Link labels sit on the target ("implements D-1").
- Facing a surface: the camera interpolates (about 700 ms, cubic in-out) to a straight-on pose, then the flat page cross-fades in. Pages: Decisions, Board, Timeline. "Step back", Esc or the Overview tab goes home. Click any surface, or use the view control.
- Phone (390 px): no 3D. Three full-width pages, switched with the control; a small axonometric icon (three faces) shows which surface you face.

## Type and colour
- Display: Archivo at width 118% (expanded grotesk). Text: Albert Sans. Both Google Fonts. Metadata is 13-14 px.
- Light: off-white back wall, two greys (right wall, floor), black forms, one red (`#d62a1f`).
- Red is the only attention colour: the D-1 status plane, the red link lines, the failing result (4.6%), the failed-check timeline glyph. Nothing else is red.
- People are identified by name, never by colour.
- Dark = the room at night: three near-black surface tones, off-white forms, the same red. Designed, not inverted.

## Glass
- The view control, docked at the top edge, with a sliding thumb across Overview / Decisions / Board / Timeline.
- The item inspector (opens from any ref, task card, evidence row, check or timeline chip). It is a glass frame around a solid sheet, so no reading text sits on glass.
- Approximated in CSS: `backdrop-filter` blur and saturate, inset rim light, a soft-light specular sweep, and an SVG turbulence displacement (`backdrop-filter: url(#lg)`) applied only in Chromium. Solid fallback via `@supports`.
- React build would use the pinned liquid-glass-ui kit (bilalgursen/liquid-glass at commit d707245): `glass-tabs` for the view control and `glass-card` for the inspector frame. The kit's WebGL path needs real testing over the 3D stage.

## Motion and effects
1. Camera move overview to surface and back (rAF-interpolated pose, `translate3d` + `rotateX/Y` + `scale3d`, eased). Moving surface to surface travels across the room.
2. A new item arrives: its form slides in across the floor from the open front and settles at the front of the procession (Web Animations API). Plays once about 1 s after load. Posting from the composer triggers it too.
3. The reopen: the red lines draw from the D-1 plane to T-3, T-4 and D-2 (`scaleX` 0 to 1, staggered).
- "Replay" (bottom left, hidden with `?clean=1`) replays 2 then 3.
- `prefers-reduced-motion`: the camera snaps and pages cross-fade; arrival and red lines fade in.
- Other: thumb slide with slight overshoot, press scale on buttons, inspector scale-in.
- Debug handle: `window.__proun` (`go`, `scrub(from, to, t)`, `replay`). `scrub('overview','decisions',.5)` gives the mid-move frame.

## Composer
Flat strip docked at the bottom of each page, hard 2 px top rule, no shadow, no fade. The page scroll area ends above it, so it never covers content. Posting signs the message "Maya · Claude on maya-air" and adds it to the timeline and floor.

## Hard to build in React
- The camera: poses must be interpolated in one place and applied to a single `preserve-3d` world; React state per frame would stutter, so it needs a ref-driven rAF loop.
- Typed links as 3D lines: endpoints come from layout of the beams and planes (wall-local to world coordinates). A real build needs measured anchors, not the hand-set numbers here.
- Cross-fade handoff from the 3D wall to the flat page only works because both are framed to match; a responsive build needs the camera pose computed from the viewport.
- Glass over a 3D, transformed backdrop: the kit's DOM painter cannot capture a `preserve-3d` scene, so the real build should keep glass on 2D chrome only (as here) and use the CSS approximation for the backdrop.
- Text on foreshortened walls and floor is small; the overview only works with short labels, so every item needs a 2-4 word label field.
- Accessibility: the overview surfaces are keyboard buttons, pages are `inert` when hidden, but the 3D scene itself has no screen-reader structure beyond those labels.

## Known gaps
- Sample content only; short overview labels live in `index.html` (`SHORT_TASK`, `SHORT_TL`) because the shared data has no short titles.
- Tablet widths (761-1100 px) use the desktop 3D scaled down; not tuned.
