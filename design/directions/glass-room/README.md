# Glass room (round 6, fix pass)

Open `index.html` (`?clean=1` hides the option switcher, `?noclaim` skips the auto claim). Sample data only (`../shared/room-content.js`). Plates come from `../glass-office/plates/`.

## Layout (1440 x 900)
- Backdrop: the plate, sharp (no blur, no veil), top-aligned so the ceiling light slot, the glass wall and tree, the back-right door and the floor all stay visible. Damped pointer parallax (off for reduced motion).
- Top left: one glass bar, "Acme" then the room tabs (Pro launch, Onboarding, EU billing, Hiring, Leads with a lock). Current room filled; rooms that need you carry the red dot. A "Back to room Esc" pill appears when a panel is focused. Top right: Maya's disc.
- Centre column (in front of the back wall): a small "Needs you · 1" glass card (question, reason, signature, two actions, "See the evidence"), then the "Decisions" panel (header "What the team agreed, and why.", tabs, the decision, checks, waiting items).
- Left panel "Messages" (in front of the glass wall) and right panel "Tasks" (in front of the right wall). Frames tilt 5 degrees; text stays flat. Each has a title, one plain line and a count. Side panels show a compact summary and an "Open" affordance on the header; click anywhere on them to focus.
- Focus: Messages gets the composer; Tasks gets a detail pane. The Needs-you card and its actions also work from the side summary.
- Dock: each person with their AIs, plus "holds T-n" from claimed tasks. No presence or online state.
- Leads room (people only): banner "People only. No AI can read or write in this room.", "Decision log" across rooms (click a row to walk to that room and its decision), "Leads notes" signed without an AI, "Private decisions". Corridor shows a small lock plate on the last door.
- Below 1180 px: one column, bottom switcher (Decisions, Messages, Tasks with counts), no overlap, room tabs scroll sideways.

## Glass
Warm white tint at 80%, 22 px backdrop blur, one 1 px white rim, one specular line on the top edge, soft contact shadow on the floor under each panel. No displacement filter.

## Motion
Focus swing 600 ms ease-out; claim of T-5 at 2 s; the room walk (room, door, corridor, next room, about 2 s, hash and Back work, reduced motion cross-fades). Hooks: `window.__draft.focus / walk / room / claim`.

## Known gaps
- `hiring-2.jpg` does not exist yet. Hiring uses `onboarding.jpg` until it does (the page probes for it and swaps it in); it needs its own framing check.
- Leads uses `hiring.jpg` with a lower panel top (206 px) to clear the ceiling slats.
- Coverage is about 62% at 1440, with the room visible around and between panels.
- Fonts load from Google Fonts. Safari, Firefox, real touch devices and screen readers were not tested.
