# Mill (round 4)

**Idea.** A converted 1880s brick mill workroom. The room photo (`plates/room.jpg`) is the interface. Words are crisp HTML mapped onto the real surfaces with CSS `matrix3d` homographies, inked with multiply blend. One attention colour: the red enamel clip.

**Surface map.**
- Steel rail: the board. Three groups of cards (open T-5, T-6; claimed T-7, T-3 with the red clip; done T-1, T-2, T-4), with group tags. Click opens Board.
- Framed board on the right wall: D-1 Pricing statement and a "Reopen proposed" stamp. The label "Needs your look · Reopen Pricing?" with Sam's signature sits beside it on the floor. Click opens Decision.
- Sheets on the oak table: evidence count, C-2 result, C-1 "Day-45 churn 4.6% · limit 4%". Click opens Decision.
- Doorway: hover shows "Next room: Onboarding redesign". Click pushes through the door to a plain placeholder with a way back.

**Type.** Barlow Condensed (headings, surface text), Barlow (body), IBM Plex Mono (refs, metadata). Reading views are cream stock with black rules and paper grain. People are enamel discs (steel blue, ochre, verdigris, plum).

**Motion.** Light on the board and clip rises on load (a brightened clipped copy of the photo, no gradients). Slow damped parallax. Hover lifts a surface's light and shows its name. Click pushes the camera (scale and translate of photo plus overlays, 800 ms) then cross-fades the reading page. Esc or "Room" pulls back. Reduced motion turns off drift and shortens moves.

**Glass.** Top nav only, with a solid fallback. Reading pages start below it.

**Hooks.** `?clean=1`, `window.__draft.go/push/attention` (plus `hover`, `doorMid`, `audit`).

**Known gaps.**
- Table sheets are very oblique: measured on-screen type is about 14 px vertical, so it reads small and wide. Board face is about 14 px horizontal at 1440.
- Phone crop shows the board and door only; the rail is reached through the Board tab.
- Not tested in Safari or Firefox. No dark mode. The design-critic subagent was not run.
- The door push is verified only as a static mid-frame, not as a played animation. Fonts load from Google Fonts.
