# Rooms design system (`web/src/ui`)

The parts of the approved glass room (design round 8f), as React 19 client components. Import from `@/ui`. See every part in its states at `/design-system` (dev server; it answers 404 in production unless `ROOMS_DESIGN_SYSTEM=1`).

## Rules

1. **Glass only on controls, rims and overlays.** Buttons, the view switcher, the search field, popovers and the toast may be glass. Reading text (decisions, tasks, messages, notes) sits on a solid sheet (`Panel`), never directly on glass or on a room photo.
2. **Every glass part has a fallback.** The kit draws with WebGL2. Without it, each part keeps its plain CSS look (same shape, colours and layout) and works the same. Test with `/design-system?fallback=1`, which hides WebGL2 before the page mounts.
3. **Reduced motion means no deformation, fades only.** The kit follows the system setting. Rooms parts (`useSpringy`, `Panel`, `Toast`) read `useReducedMotion()`, which also honours a `MotionProvider` override (the gallery toggle). Nothing squashes, stretches or springs; panels and toasts fade over 160 ms.
4. **Motion stays small and interruptible.** Squash and stretch is at most about 6 percent. A new press or hover while a spring runs keeps its position and speed. Numbers live in `motion.ts` and mirror the CSS variables in `src/app/globals.css`.
5. **No glows, gradients or new accent colours.** Red is the "Waiting on you" marker (someone waits on you) and "Against"; green is "For". Nothing else is red or green. In-row actions use the quiet outline `.rm-act`, never a glass pill.
6. **No presence.** A disc shows who a person is. It never shows online state, read receipts or activity.
7. **Light only.** This pass covers light mode. Dark mode is out of scope; the tokens, glass tints and photos are tuned for light, and nothing here reads `prefers-color-scheme`.

## Tokens

In `src/app/globals.css`: ink, muted, line, sheet, `attn` (red `#c2371f`), `evidence` (green `#2b6a46`), 12 person disc colours, the three-step type scale (`--t-panel` 26, `--t-item` 17, `--t-meta` 14), radii, panel widths per view (`--pw-*`), and motion (`--ease`, spring stiffness 420 and damping 26, 420 ms panel morph). Fonts are Figtree (`--font-sans`) and Geist Mono (`--font-mono`) through `next/font`. Tailwind utilities exist for the colours (`bg-sheet`, `text-muted`, `text-attn`, `bg-disc-3`).

Light only for now. Dark tokens go in the marked `.dark` place in `globals.css`; `dark:` utilities follow a `.dark` class, not the operating system.

The glass kit reads a CSS variable named `--glass-tint` on a glass element as a colour. Do not use that name for anything else. Our tint triple is `--tint-rgb`.

## Parts

| Part | What it is |
| --- | --- |
| `GlassSwitcher` | Bottom view switcher. `items` with `label`, `count`, optional `waitingOnYou` (red marker plus words for screen readers). One tab stop, arrow keys. |
| `GlassButton` | Variants `primary`, `secondary`, `quiet`; sizes `md`, `sm`; optional `icon` (`back`, `forward`, `rooms`, `filter`); `disabled` (lighter, keeps its place, ignores clicks). Label is a short string. |
| `GlassSearch` | Controlled glass search field. Removable `tokens`, optional `count`, and a `filter` trigger. The page owns the popover: pass `filterAnchorRef` and anchor a `GlassPopover` to it. Escape clears. |
| `GlassPopover` + `PopoverSections` | Portal popover anchored to a trigger (`anchorRef`) with a pointer on the nearest edge. Prefers `placement` and flips to another side, then slides, to stay inside the viewport. Escape or an outside press closes it. `PopoverSections` draws lists, two columns, icon grids, a suggested row, a photo strip and a "More" fold. `computePosition` is the pure placement function. |
| `useSpringy` / `springy` | Press, hover and open squash and stretch on any element. The hook returns a ref; `springy(el, opts)` is the plain-DOM version. |
| `Toast` | Glass pill above the switcher with an optional action (Undo). Hides itself after 4.2 s. |
| `Panel` | Solid sheet with a header slot (`title`, `caption`, `actions`). Give it a `viewKey`, `width` and `minHeight` per view; when `viewKey` changes it springs between sizes (about 2 percent overshoot, 420 ms) while the old content fades out and the new content fades in. |
| `Disc`, `DiscStack` | Two initials on one of 12 person colours (stable from an id). `DiscStack` shows at most 3 discs, then "+N", with "N people" in words if asked. |
| `StatusMark` | "Waiting on you": a red marker plus words. `kind="quiet"` is plain muted words ("Settled"). |
| `DecisionGlyph` | The diamond that marks a decision wherever it appears. |
| `icons` (`RoomIcon`, 24 components) | Line icons on a 20 px grid, 1.5 px stroke, `currentColor`. |
| `room-identity.ts` | `pickRoomIcon(name)`, `suggestRoomIcons(name, current?)` (five, best first), `pickRoomPlate(name, platesInUseOnFloor)` (stable, no repeats on a floor of 12), `ROOM_PLATES`, `CORRIDOR_PLATE`. Pure, no imports. Test: `npm run test:unit`. |

## Controls

Rules and timings: `docs/ui-feel.md`. Styles: `controls.css` (imported by `globals.css`). Looks are in `@layer components`, so Tailwind utilities win. Show: the "Controls" section at `/design-system`.

| Class | Use |
| --- | --- |
| `rc-btn`, `rc-btn-quiet`, `rc-btn-danger` | Main (44 px, one per form), quiet (32 px), quiet with `--attn` text. Use one of the three, not two. Exported as `buttonClass`, `quietButtonClass`. |
| `rc-input` | Input, textarea (grows), select (`inputClass`). `rc-select` is the same for a bare select. Set `aria-invalid="true"` for the error line and one nudge. |
| `rc-check`, `rc-radio` | On the native `input`. Put it in a `label`. |
| `rc-disclosure` | On `details`; write a normal `summary`. |
| `rc-link` | `linkClass`. |
| `rc-error` | The sentence under a field. |
| `rc-reveal` | `<div className="rc-reveal" data-open={open}><div>...</div></div>`. One child; give it 4 px or more of inner room. |
| `rc-arrive` | On each arriving item with `style={{ "--i": index }}`. Delay stops growing at the sixth. Do not use on first page load. |

| Component | Use |
| --- | --- |
| `SubmitButton({ pending?, tone?, className?, ...button })` | Form button. `tone` is `main` (default), `quiet` or `danger`. Without `pending` it follows the enclosing `<form action>`. Do not swap its label while waiting. |
| `CopyButton({ text, label = "Copy", tone?, className?, ...button })` | Quiet by default. |
| `ConfirmStep({ label, title, detail, confirmLabel, pending?, onConfirm?, action?, children?, disabled?, className? })` | Delete, remove, leave. Renders its own form: do not nest it in a form. |
| `Check({ on, size = 16 })` | Tick that draws when `on` turns true. |

## Files

- `liquid-glass/` is the kit, copied verbatim from the project's design lab with its `LICENSE` (MIT). Do not edit it; ESLint skips it. Pin: `@ui-sdk/core` and `@ui-sdk/react` at exactly `0.1.0-beta.13`.
- `glass.css` holds the glass controls' look and the popover shell. `parts.css` holds the reading parts and the toast.
- Photos are in `public/rooms/plates/` (12 room photos and `corridor.jpg`, each under 350 KB).

## Audit (R4-T9)

`tests/audit.spec.ts` runs the audit on one seeded team (`tests/seed-team.ts`): axe (WCAG 2.2 AA plus best practice, no serious or critical findings) on the hallway ring and list, the Change popover, each room view, a decision detail, Leads, Connect, Connected apps, sign-in, sign-up and the consent page; a keyboard walk of every flow; phone (390 x 844) and tablet (768 x 1024, 1024 x 1366) layouts for sideways scroll, clipped and covered controls and a panel under the switcher; reduced motion (the ring, the panel, popovers, folds and tasks fade instead of moving); text contrast of glass over all 12 photos and the corridor (4.5:1, measured on pixels with the text hidden); and the main flows with WebGL2 turned off. Findings that are not serious are written to `test-results/audit/`. `REVIEW_SHOTS=1 npx playwright test -c playwright.review.config.ts` builds the app into `.next-review`, serves it with `next start` (no dev badge) and writes the review shots to `test-results/review/`.

## Checks

`npm run test:unit` (room identity), `npm run test:e2e` (the gallery spec in `tests/design-system.spec.ts` plus the rest). Set `DS_SHOTS=1` to write gallery screenshots to `test-results/design-system/`.
