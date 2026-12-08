# Atelier (round 4)

Open `index.html?clean=1`. One self-contained file plus `plates/room.jpg`. Fonts load from Google Fonts: Shippori Mincho (serif) and Zen Kaku Gothic New (sans).

## Governing idea
A calm Japanese-modernist workroom. The room is a photograph. Words are crisp HTML set onto the real paper surfaces with `matrix3d` homographies measured from the plate, inked with a multiply blend. The only red is the vermilion seal on the sheet that waits for the reopen.

## Surface map
- Scroll in the alcove: decision D-1 (ref, "Pricing", statement, decided date). Click: Decision view.
- Paper slip beside the scroll: "Needs your look · Reopen Pricing?" with Sam's signature. A faint ink hairline runs from the seal along the gap between sheet rows to the slip, drawn once on load.
- 12 sheets on the shoji wall: board. Column 1 is a header sheet per row (Open 2, Claimed 2, Done 3). Tasks sit flush right, so T-3 (Pricing page) lands on the sealed sheet. Blank sheets stay as retired paper. Click: Board view.
- Three sheets on the table: evidence for, evidence against, latest check (C-1 not met). Short words only. Click: Decision view at evidence or checks.
- Open sliding screen to the engawa: hallway. Hover: "Next room: Onboarding redesign". Click: push through, cross-fade to a placeholder with a way back.

## Type and material
Serif for statements and titles, light sans for metadata (13 px minimum). Reading views are washi sheets (inline SVG fibre noise). People are hanko-style round seals with two initials in sumi, indigo, moss and ochre. One glass element: the square top navigation, with a solid fallback.

## Motion
Damped pointer parallax (about 1.2%, off for reduced motion and while pushed). Hover lifts a flat light on the surface and shows an HTML caption. Click pushes the camera in (820 ms, ease in-out), then the reading view cross-fades in. Esc or "Room" pulls back. On load the scroll and sealed sheet light rises, the slip fades in and the hairline draws.

## Hooks
`window.__draft.go(view)` (room, decision, board, next), `.push(surface, t)` (decision, board, evidence, checks, door), `.attention(t)`.

## Known gaps
- The sliding screen does not physically slide further; the door push is a zoom and cross-fade (the plate has no clean background behind the panel).
- Table sheets are oblique; text there is short and foreshortened by design.
- Phone crop shows the scroll and slip; the board is reached through the nav tabs.
- Hit areas are bounding rectangles. No dark mode. Fonts need network access.
