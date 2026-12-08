# Skyspace

Sources: Light and Space (James Turrell's skyspaces) and the rotunda reading room.

**Governing idea.** The room is a quiet chamber lit through one opening. What needs a human look sits in the opening (the aperture). Everything else is the calm wall of record below it.

## Spatial model
- One centred column (680 px). At the top, a knife-edged **aperture**: a 460 px circle on desktop, an arch on phones, filled with one flat colour. No gradient, no shadow, no blur on its edge.
- The aperture holds the one state that needs a look in the largest type on the page: "4.6%" with "Reopen proposed", plus "Agree to reopen" and "Keep the decision". When nothing needs a look it shows the last decision, calmly.
- **Timeline** is a column of signed entries. Glyph by kind: circle = message or evidence, bar = decision, square = check result (hollow square = check due). Decisions get a rule and larger type. Signature line: "Sam · Cursor on sam-mbp". Person identity is by name only.
- **Decision** (the signature move): the camera dollies into the aperture. The colour field grows until it is the page backdrop, the view swaps underneath, then the field recedes into a small aperture dot at the head of the decision page. Going back reverses it. The page shows the decision sentence as the headline, Lena's concern as the one pull quote, "Maya, Dev and Sam agree." on one line, the cut option in muted text with its reason, quotes tagged with the option they support or argue against, both checks with results, and the impact list with hairlines.
- **Board**: Open, Claimed, Done in three columns (stacked on phone). Holder shown once per task; "serves D-1" shown once for the board.
- **Composer**: flat, full column width, a 2 px top rule, no shadow, no fade. Content has 150 px bottom padding.

## Colour
- One signal: the aperture colour. Daylight `#BBD7EC` = calm, dusk `#EC9B73` = attention. It appears nowhere else (the small dot on the decision page is the same aperture, and the falling disc is the aperture colour in transit).
- Wall `#EDEBE5`, ink `#17181C`, muted `#585A61` (above 6:1). Buttons and rules use ink only.
- Dark = a night skyspace: wall `#0B0C10`, calm aperture deep blue `#1C2E63`, attention dusk `#DD7B50`; ink on the aperture is chosen separately (not inverted). `?theme=dark`, the OS setting, or the "Dark" text button.

## Type
Schibsted Grotesk throughout (400 to 700). Body 17.5 px, metadata 13.5 to 14 px, sentence case. Display: 4.6% at up to 112 px, decision headline up to 60 px.

## Glass (only the view switch and overlays)
- View switch: CSS `backdrop-filter` blur and saturate, rim light (1 px border plus inset top highlight), specular gradient, sliding glass thumb with a springy cubic-bezier. On Chromium it also adds an SVG displacement filter (`#refract`) to the backdrop; other browsers get blur only, and browsers without `backdrop-filter` get a solid fallback.
- The switch overlaps the aperture's lower edge, so the colour field shows through the glass.
- Overlays (item detail sheet that slides up, confirm dialog): a glass frame around a solid reading panel, so glass never sits under reading text.
- React build, from the pinned kit (`liquid-glass-ui`): **GlassTabs** for the view switch, **GlassCard** or **GlassPopup** frame for the detail sheet, **GlassDialog** for confirmations, **GlassButton** for dialog actions. Aperture buttons stay solid and are not glass.

## Motion
1. **Arrival**: about 1 s after load, a disc leaves the aperture's lower edge, falls through the glass switch, morphs (colour, size, radius) into the entry's glyph while the entry unfolds. Also used when sending from the composer.
2. **Reopen**: aperture colour moves daylight to dusk over 1.5 s while the text cross-fades. Also runs in reverse for "Keep the decision".
3. **Dolly** into and out of the decision: `clip-path` circle (desktop) or inset arch (phone) animated with WAAPI.
- "Replay" (hidden with `?clean=1`) shows the aperture calm, removes the 4.6% entry, then replays 1 and 2.
- `prefers-reduced-motion`: no disc, no dolly; views cross-fade and colour changes take 0.25 s.

## Notes
- Open with `#decision` or `#board` to start on a view. `?clean=1` hides the replay and theme buttons and the option switcher.
- Everything renders from `window.ROOM`.
