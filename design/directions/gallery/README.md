# Gallery (round 4)

Open `index.html?clean=1`. One self-contained page plus `plates/room.jpg`.

## Governing idea
A quiet museum room. Decisions are the exhibits, evidence sits under glass, the room's words are set like museum wall text and engraved plinth labels. Nothing is faked: the photo supplies the glass, the stone and the light, and HTML is laid on it.

## Surface map
Each overlay is a plain HTML rectangle mapped onto a quad measured on the plate with a runtime `matrix3d` homography.

| Surface | Content |
|---|---|
| Travertine plaque | D-1 wall text: label, "Pricing", statement, signature. Red dot in the photo is the attention colour. |
| Caption card above the plaque | "Needs your look · Reopen Pricing?" with Sam's signature. Rises after a quiet light lift on the stone. |
| Front vitrine plinth (walnut) | Engraved "For · 3" and three short quote fragments. |
| Back vitrine plinth | Engraved "Against · 2" and two fragments. |
| Walnut ledge cards | Day over month, oldest left, newest nearest the plaque. Hover gives the 2-3 word label. |
| Concrete under the ledge | Cream wall label: "Board / 7 tasks · 2 claimed". |
| Doorway (enfilade) | Hover: "Next room: Onboarding redesign". Click pushes through, then a plain placeholder. |
| Glass nav | Room name, Room / Decision / Board. Square-cornered, solid on reading pages. |
| Bottom right | People strip: four cast discs with names; AIs on hover. |

Clicks: plaque or vitrines open Decision (vitrines scroll to Evidence), label opens Board, ledge or cards open Timeline (an extra page, reachable only from the ledge).

## Type
Newsreader (titles, wall text, reading body) and Hanken Grotesk (captions, metadata). Reading views are catalogue pages on warm paper with a faint fibre noise, hairline rules and a left rail of section labels. Discs: bronze, stone, slate, oxidised copper; never red.

## Motion
Pointer parallax of about 1.2% (damped; off for touch and reduced motion). Hover lifts the surface light with a flat screen-blend and shows a caption. Click pushes the whole layer (photo plus overlays) 820 ms, ease in-out, then cross-fades the reading page. Esc or Room pulls back. Reduced motion: no drift, near-instant moves.

`window.__draft`: `go(view)`, `push(surface, t)`, `attention(t)`, plus `hover(id)` and `tip(...)` for screenshots. Surfaces: plaque, vFor, vAgainst, ledge, label, door.

## Known gaps
- Quote fragments in the room are on the plinth faces, not on the oblique sheets (too skewed for 14 px). Ledge cards carry only a date, not a label (card width 30 to 65 px); labels show on hover.
- Resolving the attention state in the Decision page hides the caption and light, but the red dot is in the photo and stays.
- Phone: the plaque is cropped about 10 px at each edge and the dot sits at the right edge. The ledge, front vitrine, Board label and door are outside the phone crop, so Board and Timeline are reached through the nav only (Timeline not at all on phone).
- Text under 14 px at widths below 1440 on the plinths, cards and labels (sizes scale up with the photo only when the viewport is narrower than 1536 px cover scale); verified at 1440 and 390 only.
- Fonts load from Google Fonts; offline falls back to Georgia and Helvetica.
- Not built: dark mode, the second room, design-critic review. Mid-push and hover screenshots use `__draft` hooks; the live click flow was tested with real clicks in Chrome (no console errors).
