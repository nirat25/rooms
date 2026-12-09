# Glass room (round 7: one panel at a time)

Open `index.html` (`?clean=1` hides the option switcher, `?noclaim` skips the auto claim). Sample data only (`../shared/room-content.js`). Plates come from `../glass-office/plates/`. Screenshots are in `shots/` (`r7-*.png`, taken with `?clean=1`).

Thesis: Rooms helps a teammate see what a room needs from them and act on it, by making each part of the room one clear surface you step up to.

## Layout (same model at every width)
- One panel at a time, on the room's centre axis (about 940 px at 1440), with the sharp room plate around it. The panel is as tall as its content, up to the space above the switcher. Long content scrolls inside; a small script trims the scroll area so the panel ends on a whole row (Messages: the newest row is whole at rest).
- Bottom switcher: glass segmented control, Decisions, Tasks, Messages, each with a plain count. The red dot sits on the view that holds what needs you. Keys 1, 2, 3 and Left/Right switch. Leads shows Decision log and Notes.
- Top left: "Acme / Pro launch" opens a glass sheet of rooms (name, red dot, lock for Leads, one short status). Top right: a stack of people discs opens a popover of people and their AIs. No presence.
- Switching: the current panel scales to 0.94, slides back and fades; the next comes forward from behind in switcher order. 420 ms, ease-out cubic, no bounce. Reduced motion: cross-fade.
- "Needs you": a compact glass card in front of the Decisions panel's top edge (larger scale, stronger contact shadow). Question, one reason line, proposer, two actions, "See the evidence". Acting shows a short confirmation in the same card, then the card settles into the decision, which carries "You agreed... Undo". Nothing is rendered when nothing needs you.

## Panels
- Decisions: a list (about 280 px) and the chosen decision: statement, options (check mark chosen, cross cut, one reason line), evidence "3 for · 2 against" (expands to quotes), concern, checks as plain phrases (red only when failed). On narrow widths the list pushes to the detail with a back control.
- Tasks: Open, In progress, Done lanes (Done shows the latest three, then "+N more"). Lane widths follow the longest title so titles stay on one line. Open cards show "Claim" on hover or focus (always visible on touch and narrow). Claim signs "Maya · Claude". In progress cards show the holder and a one-line state. A card opens a detail sheet over the panel (ID, status, holder, decision served, history, one action: Claim, Mark done, Release or Reopen). The load animation (Dev's Codex claims Billing FAQ) runs the first time Tasks opens. Narrow: grouped list.
- Messages: one feed, oldest at top, opens at the newest, day separators, one message row (name, AI and machine muted, time at right, body below), system events as single muted lines with a glyph, composer docked at the foot ("as Maya · Claude").
- Leads (people only): the room title reads "Leads (lock) People only". Decision log: two-line rows (room chip and title; "Decided by Dev · 12 Feb" with status at right), a check line only when failed or due within 7 days, private decisions with a Leads chip. Notes: the Messages pattern, signed "as Maya".

## Phone (390)
Slim photo strip with the room button and people stack. The needs card is first, then the panel. The switcher is docked at the bottom over a solid fade; the panel stops above it.

## Glass
Warm white tint, 40 px backdrop blur, one 1 px white rim, one specular line, soft contact shadow. The needs card and popovers use a higher opacity as a solid fallback. Glass is not used under long reading text beyond the panel itself.

## Hooks
`window.__draft`: `view(name)`, `room(id)`, `walk(from, to, t)`, `claim(t)`, `swap(t, to)` (frozen mid panel swap), `state`. Room walk: room, door, corridor, next room, about 2 s; hash, `[`, `]` and Back work.

## Known gaps
- Message times are made up for the sample (data has dates only).
- Fonts load from Google Fonts. Safari, Firefox, real touch devices and screen readers were not tested.
- Hiring uses `hiring-2.jpg`, Leads uses `hiring.jpg` (same camera as other rooms).
- Panel top is fixed near the ceiling slot; panels that are short leave a lot of room visible below.
