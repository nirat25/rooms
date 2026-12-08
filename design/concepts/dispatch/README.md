# Dispatch

Open `index.html`. Views: glass dock tabs or `#timeline`, `#decision`, `#board`. "replay" controls (top right, hidden with `?clean=1`) re-run the motions. `?theme=dark` forces dark.

- **Seed string:** `g9av76rwbgmhczhwrpzfrnyf53w4cbvwe8y0f8u58q2z6w36`
  Read as: `rwbg` (red, white, black, grey) suggested black ink on white paper with one hot colour; `76`, `53`, `8y0f8u58` suggested a many-column grid with uneven spans.
- **Named inspiration:** a newspaper front page and magazine layout (Bloomberg Businessweek covers): one headline, uneven columns, bylines, highlighter.
- **Governing idea:** the room is a front page where the one thing that changed is the headline and everything else ranks below it.

## IA and hierarchy

- **Spatial model:** an editorial grid with a persistent byline column. Hierarchy is size and span, not lines or boxes.
- **Timeline:** the newest item is the lead headline ("Churn 4.6%, limit 4%") at 128 px, with a highlighter line "Reopen proposed for Pricing". Below, a six-column grid: stories span 2 or 4 columns; decisions have a thick person-colour top bar (the bar glyph); check results get a square, other items a circle. Reply, 5 pull-quotes (behind a native `<details>`) sit inside their stories.
- **Bylines column (left, sticky):** the four people, with role, AIs and machines. Click a name to filter; a native kind `<select>` sits under it.
- **Decision page:** a full-width highlighter banner "Reopen proposed" with the check result, then a headline, then options as lead (boxed) and cut (struck), evidence as large serif pull-quotes with authors, agreement as signature rows (the concern is highlighted), and "What changes with this decision" as an arrowed typed-link list.
- **Board:** three newspaper columns with hairline rules and no card boxes. Claimed has a highlighter under its heading. Each task shows person, AI, machine, wait note, decision served.
- **Navigation:** one bottom glass dock holding the view tabs and the composer.

## Type, colour

- Schibsted Grotesk 400 to 900 (tight, heavy headlines), Instrument Serif italic for quotes, DM Mono for ids.
- White paper, black ink. Person colours: Maya violet, Dev blue, Sam green, Lena magenta. The lemon highlight `#fff04d` is reserved for "needs attention" and the Claimed heading.
- Dark: near-black paper, lighter person colours; highlighter stays lemon with black text.

## Where glass is used

Only the bottom dock (tabs plus composer, one surface) and the person dialog. A paper fade sits under the dock. Solid fallback via `@supports`.

Real React build: `GlassTabs` inside a `GlassCard` dock, `GlassInput` + `GlassButton` for the composer, `GlassDialog` for the dialog.

## Motions (reduced-motion safe)

1. **Arrival:** the new item becomes the lead; a person-colour block sweeps across the headline and reveals it (`source-components/rectangular-text-reveal`); the old lead drops into the grid.
2. **Hand-off:** task FLIPs from Claimed to Done (`source-components/gsap-flip-card` technique), then a highlighter marks it off and fades.
3. **Status change:** the banner wipes in and the status word rolls from "Agreed" to "Reopen proposed" (`source-components/rolling-text` idea).

Also: `liquid-glass-ui/tabs`, `make-interfaces-feel-better` (no cards on the timeline; one highlight colour).

## Risks

Strongest: the first screen answers "what changed" in one second. Risk: size-ranked layout depends on one clear lead; when five things change on one day, the lead rule needs a policy. Large type needs a fixed maximum length for titles.
