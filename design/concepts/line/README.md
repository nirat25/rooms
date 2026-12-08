# Line

Open `index.html` in a browser. Views switch with the glass tabs or `#timeline`, `#decision`, `#board`. The small "replay" controls (top right, hidden with `?clean=1`) re-run the three motions. `?theme=dark` forces dark.

- **Seed string:** `23trc0gryasz9y5gjdkdco1yrts3gjafzm8akaneznelewu2`
  Read as: the leading `23` and the runs `trc0gry`, `zm8`, `zn` suggested a numbered line with stations and a grey-black ink; the repeated `a`/`z` ends suggested terminus signs.
- **Named inspiration:** transit signage and departures boards (Swiss and Japanese rail: one trunk line, condensed capitals, black plates, split-flap status).
- **Governing idea:** a room is one route; every item is a stop on it, and a decision is an interchange where lines leave.

## IA and hierarchy

- **Spatial model:** one vertical axis. Date gutter, trunk line, content. Time is the geometry.
- **Timeline:** the newest stop is a black plate (the only thing that needs attention). Month "zones" are black labels on the line. Glyphs sit on the trunk: circle = item, wide bar = decision, square = check result, open square = check due. Person colour fills the glyph and the person badge. A reply is a spur off the stop.
- **Decision page ("interchange"):** status plate and check result first, then options, then evidence. The impact list is drawn as lines leaving a D-1 bar, each branch labelled with its typed link (implements, derived from). Agreement is four signatures; the concern is hatched.
- **Board ("departures"):** one always-dark panel with Open, Claimed and Done groups as rows: No., Task, Who (person, AI, machine), Serves, Status. Short text only, so dark signage is safe to read.
- **Filters:** person chips and a native kind `<select>` above the route.

## Type, colour

- Archivo variable width (62 to 125) for condensed sign capitals and headings, 400 for reading text. IBM Plex Mono for ids, dates, machines.
- Paper `#f2f0e8`, ink `#111317`. One colour per person, like metro lines: Maya vermilion, Dev blue, Sam green, Lena amber. No other accent. The alert state is carried by a hatched bar, not a colour.
- Dark: warm black paper, plates invert to cream.

## Where glass is used

Only the floating top bar with view tabs (sliding glass thumb), the bottom composer, and the person dialog. A paper-coloured fade sits under the composer so no reading text shows through glass. Solid fallback via `@supports`.

Real React build: `GlassTabs` (view tabs, inside a `GlassCard` or `GlassLayer` top bar), `GlassInput` + `GlassButton` (composer), `GlassDialog` (person dialog). Source: `animation-graph-designer/assets/liquid-glass-ui/src/components/liquid-glass/`.

## Motions (all respect `prefers-reduced-motion`)

1. **Arrival:** a new stop grows in, the trunk draws down to it, then the station pops (effect: calm timeline reference `source-components/timeline`; implemented with WAAPI height and scale tracks).
2. **Hand-off:** T-7 travels from Claimed to Done by FLIP (`source-components/gsap-flip-card` technique, native WAAPI), the owner's colour pulses behind the row, the status flaps (`source-components/depth-flip-text` idea).
3. **Status change:** "Agreed" flaps to "Reopen proposed" character by character, and the hatch bar wipes in.

Also used: `liquid-glass-ui/tabs` (sliding glass selection), `make-interfaces-feel-better` (subtraction: no cards on the timeline, no shadows except glass), `interface-concept-designer` (single-axis spatial model).

## Risks

Strongest: time and cause are very legible. Risk: the heavy condensed capitals are loud for a daily-use room, and a long room needs month collapsing. The trunk assumes a single time axis, so a second room view would need its own metaphor.
