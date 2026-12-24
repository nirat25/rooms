# How Rooms feels

**The room stays still. Whatever you touch answers.**

The photo, glass navigation, type, colours and springs are approved (see `web/src/ui/README.md`). This page covers the controls and moments inside the panels. Binding for every screen.

## Controls (one set, in `web/src/ui/controls.css`)

| Part | Rule |
|---|---|
| Radius | Nested: sheet 24, card 14, field and button 10 |
| Height | Main button and field 44. Row action 32 (44 touch area on phones) |
| Main button | Ink fill, weight 600. One per form. Full width only on phones and sign-in |
| Quiet button | 1px line, no fill |
| Danger | Quiet until the confirm step, then `--attn` text. Never a red block |
| Field | White, 1px warm line, darker on hover. Focus: the border itself becomes a 2px ink ring. Never two rings |
| Textarea | Grows with the text. No drag handle |
| Select, checkbox, radio, disclosure | Drawn to match. No browser-default arrows or triangles |
| Links | Thin underline that darkens on hover |

## Motion

| Moment | Time | Curve |
|---|---|---|
| Press | 90 ms down, spring back | scale 0.97 |
| Hover | 140 ms | `--ease`, only under `(hover: hover)` |
| Something opens | 220 ms | `--ease`, from its own button |
| Something closes | 140 ms | faster than it opened |
| List items arrive | 220 ms, 30 ms apart, first 6 only | rise 6px and fade |
| Panel changes view | 420 ms | already built, leave it |

- Move only `transform` and `opacity`. Height may use `grid-template-rows`.
- Every motion can be interrupted. Never block a click while something moves.
- Nothing loops, except a spinner for waits over 400 ms.
- Nothing animates on first page load except the panel's own entrance.
- Reduced motion: fades only, no movement.

## Feedback

Every action answers within 100 ms, in the place it was pressed.

| Action | Answer |
|---|---|
| Waiting | The button keeps its width; its label swaps to a small spinner after 400 ms |
| Copy | Label becomes "Copied" with a drawn check for 1.6 s. No layout shift |
| Error | The field's line turns `--attn`, the sentence fades in under it, one 4px nudge |
| Delete, remove, leave | A second step opens in place: what is lost, then Confirm and Cancel |

## The five moments worth noticing

1. **Decide.** The chosen option's mark draws in, and the others step back to muted.
2. **Finish a task.** A check draws, the title goes quiet, then the row slides to Done.
3. **Catch up.** A pill in the top bar says "6 changes since you were last here". It opens a small sheet; each line opens its item, which lights once on arrival. "Mark as seen" shrinks the pill away. It never takes height from the panel (on a phone it gets one 40px row).
4. **Send.** The message rises from the composer into the feed.
5. **An AI connects.** The waiting row becomes the connected AI in place.

## Places

- **Team menu:** people, invite, and links only. It never scrolls on a laptop. Everything else lives on a Team settings page.
- **Forms:** a new task opens in its lane. A new decision opens in the reading column, with the list still beside it.

## Never

Glows, gradients behind text, bouncing text, confetti, stray accent colours, glass under reading text, a scrolling menu full of settings, a form adrift in an empty panel.
