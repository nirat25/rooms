# Carlton

Source: Memphis Milano (1981) and Ettore Sottsass's Carlton bookcase. Structure and material language, not costume.

## Governing idea
The room is one piece of furniture. A central column holds the decisions. Four compartments, one per teammate, hold that person's AIs, tasks, latest contribution and messages. You see who holds what and what everyone builds toward.

## Spatial model
- **Furniture (default, desktop):** black carcass. Top shelf: unclaimed tasks (T-5, T-6) with a Claim action. Left: Maya, Dev. Right: Sam, Lena. Centre column: D-1 (status plate, sentence) with a stem to D-2. Base: done tasks, quiet.
- **Board = furniture:** claimed tasks sit in the holder's compartment. Hand-off and Claim move the card between compartments.
- **Decision:** the column expands (clip-path from the column's own rect) to fill the piece. Display headline, status plate with 4.6% vs 4%, "Agree to reopen" / "Keep the decision", Lena's concern as the one pull quote, "Maya, Dev and Sam agree", options (cut one muted with reason), evidence marked For / Against, checks, impact list.
- **Timeline:** a sheet slides over the furniture. Signed entries, newest first. Glyphs: circle = message, bar = check / tasks / evidence / room, square = decision. Decision entries are heavier (5 px rule, 30 px headline).
- **Phone (390):** column, then the shelf as a horizontal row, then the four compartments, then the base.
- Detail panel: click any task or item. Right panel on desktop, bottom sheet on phone.
- The composer posts as Maya; the new item drops into Maya's compartment.

## Type
- Display: Bricolage Grotesque (Google Fonts), 600 to 700.
- Text: Public Sans, 15 px body. Metadata 13 to 14.5 px at AA contrast.
- Names are never coloured.

## Colour
- Ink `#16130f`, paper `#fbf8f1`, wall `#d9d0bf`, carcass black.
- ONE attention colour, `#ff4f8b`: the status plate and the notches on tasks (and the matching timeline entry) affected by the pending reopen. Nowhere else.
- Person identity is a pattern on the compartment frame only, drawn in code: Maya terrazzo (seeded SVG chips as a CSS mask), Dev fine grid, Sam dot field, Lena squiggle. Shelf (stripes) and base (large terrazzo) are not people.
- Dark: carcass near-black, warm dark paper, patterns at low contrast, same attention tone. Switch with `?theme=dark`, or the OS setting.

## Shape language
Semicircles. Compartment tops are arches, the column ends in a half disc, notches are half discs, the stem ends in one, the quote mark is one. Everything else is hard-edged.

## Glass placement
Only on the view control (track and sliding thumb: backdrop blur, saturation, rim light, top specular, SVG displacement via `backdrop-filter:url(#lg)` where Chromium supports it) and on overlay edges (timeline handle, detail handle: blur only, mostly opaque). Reading areas are opaque. Fallback: solid paper when `backdrop-filter` is missing or `prefers-reduced-transparency` is set.

Pinned kit components the React build would use (liquid-glass-ui, commit d707245): the tabs component for the view control (with its spring thumb), the dialog / sheet surface for the timeline sheet and the item detail panel. Here these are approximated in CSS.

## Motion
1. Hand-off (Hand to Dev / Sam on T-7): FLIP move. A ghost of the card travels on an arc with lift and tilt and settles with a damped spring (sampled into keyframes). Other cards that shift use a plain FLIP.
2. Drop-in: a new item falls into its author's compartment with a small spring. Plays once about 1 s after load (Sam's reopen proposal), and on every Post.
3. Reopen: the status plate flips on its base edge to the attention colour, then the notches pop in on impacted tasks.
Also: spring thumb on the view control, column-to-full-piece clip-path expansion, sheet slide with settle.
`prefers-reduced-motion`: all of the above become instant state changes.
"Replay" (text button beside the switcher, hidden with `?clean=1`) resets and plays 1, 2, 3.

## Debug handle
`window.__carlton` has `replay()`, `handoff()`, `setView()` and `lastHandoff` (the Web Animation, for pausing mid-flight). `#decision` and `#timeline` open that view directly. `?nodrop=1` skips the load drop.

## Not achieved or approximate
- Glass is a CSS approximation, not the WebGL kit.
- Compartments have unequal heights (content-driven); on a 900 px viewport Lena's compartment needs a scroll.
- Arches are shallow elliptical arches, not true semicircles, so they can hold content. True semicircles are used on the column and notches.
