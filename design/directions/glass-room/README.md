# Glass room (round 6)

Open `index.html` (add `?clean=1` to hide the option switcher, `?noclaim` to skip the auto claim). Sample data only, from `../shared/room-content.js`. Plates come from `../glass-office/plates/`.

## Layout (1440 x 900)
- Backdrop: the room plate, full bleed, 4 px blur, light warm veil, damped pointer parallax (off for reduced motion).
- Top bar: "Acme / Pro launch" room switcher on the left, the viewer's disc on the right. Nothing else.
- Centre panel (about 677 px): decision tabs, then "Needs you" (headline 34 px, reason, signature, two buttons, "See the evidence"), then the decision (statement, options with the cut one struck through, evidence 3 for / 2 against, Lena's concern, checks C-1 and C-2), then "Also waiting on you". It scrolls inside.
- Left panel: Messages, signed, newest first, with a composer ("as Maya · Claude"). Right panel: Tasks (Open, Claimed, Done). Both turned 12 degrees toward the centre, 70 px deeper.
- Bottom: a glass ornament with four discs. Hover or focus shows each person's AIs and machines.
- Every contribution uses one signature: a two-initial disc, then "Sam · Cursor on sam-mbp" ("Dev · Codex in the cloud").
- Red is used only for the "Needs you" marker (and the same marker in the room menu).

## Glass
Warm white tint at 66% (60% on side panels), 28 px backdrop blur with saturate 1.25, 1 px white border, inset top highlight plus a 1 px specular line, long soft shadow, 26 px radius. Refraction only at the rim: a masked 8 px ring with an SVG displacement filter (`#rimfx`, scale 9), applied in Chromium only. Other browsers get the plain glass. No glow.

## Motion
- Focus: click a side panel, or press the left or right arrow. It swings to the centre and grows; the old centre panel moves to that side, turned and smaller. 600 ms, ease-out, no bounce. Esc returns.
- Depth: side panels sit at translateZ -70 px with content at 0.92 opacity.
- Claim: 2 s after load, T-5 Billing FAQ slides from Open to Claimed, signed "Dev · Codex in the cloud", and a message is posted.
- Room walk: open the menu or press `[` and `]`. Panels drift back and fade, the plate dollies toward the glass door, cross-fades through the corridor plate, then into the next plate; panels drift in. About 2 s. The hash follows and Back works. Reduced motion: a 0.5 s cross-fade.
- Hooks: `window.__draft.focus(panel)`, `walk(from, to, t)`, `room(id)`, `claim(t)`.

## Phone (390)
One column of glass cards: Needs you, The decision, Tasks, Messages. Sticky composer at the bottom. Room switcher in the top bar. No 3D.

## Known gaps
- Fonts load from Google Fonts; offline they fall back to a generic sans.
- Rim refraction shows tiny edge artefacts in places; it is subtle and Chromium only.
- Side panels cannot be used until focused (a click focuses them first).
- The room is calm but strongly softened; the plate is mainly a setting. The Messages list ends in a half row above the composer when scrolled (it scrolls under it).
- Safari and Firefox, a real touch device, and screen readers were not tested.
- Sample data only. Dates in the sample run across Dec 2026 to Feb 2027.
