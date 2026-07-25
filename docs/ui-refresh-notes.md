# UI Refresh — Design Foundation (Task A)

Status: **BINDING for the UI refresh.** Task A establishes the shared visual language. Tasks
B–E (auth screen, nav + empty state, room canvas, modals + feedback) build on this file and the
foundation primitives in `web/src/app/decision-room.css`. When this file and a component's
existing inline styling disagree, this file wins — migrate the component toward it.

Read `docs/rebuild-architecture.md` §11 C1 (light/executive constraint) and §10 (vocabulary)
first. Those are the hard walls this design lives inside.

---

## 0. The subject, in one line

A **Decision Room**: a founder or strategy owner pushes a **Strategy Doc** in; the platform
renders a calm executive **Visual Brief** (BLUF, maps, tradeoffs, risks, actions); an
account-gated team **Reviews** and records a **Decision status**. The reader — usually a busy
executive skimming for the ask — is the customer. The page's single job: *make the decision and
its stakes graspable in one screen, then get out of the way.*

Design consequence: this is instrumentation, not a landing page. Structure over decoration.
The whole surface stays quiet so the **one** loud thing — the decision itself — carries.

---

## 1. Palette (named) — mapped onto the existing `--dr-*` tokens

Token **names are frozen**; only values may move. Values below are the refreshed set (most are
unchanged — the existing tokens were already calm and correct; the refresh adds display-type,
a few missing tokens, and a darker accent shade for button hovers rather than re-hueing).

**One accent only.** The accent is *Indigo Ink* — a single restrained indigo. It marks exactly
three things: the current selection, the recommended option, and the primary action. It never
decorates. Do not introduce a second brand hue. The green / red / amber tokens are **semantic
signals** (positive / negative / risk), not accents — use them only to carry meaning.

| Role | Token | Value | Named | Use |
|---|---|---|---|---|
| Surface | `--dr-surface` | `#ffffff` | Paper | Cards, panels, the raised plane |
| Canvas | `--dr-canvas` | `#f8fafc` | Desk | Page ground, insets, table headers |
| Ink | `--dr-ink` | `#0f172a` | Ink | Primary text, headings |
| Ink soft | `--dr-ink-soft` | `#334155` | Ink 70 | Body, secondary text |
| Ink muted | `--dr-ink-muted` | `#64748b` | Ink 45 | Meta, captions, eyebrows |
| Hairline | `--dr-hairline` | `#e2e8f0` | Rule | Borders, dividers |
| Hairline soft | `--dr-hairline-soft` | `#f1f5f9` | Rule soft | Inner row dividers |
| Accent | `--dr-accent` | `#4338ca` | Indigo Ink | Selection · recommended · primary action |
| Accent strong | `--dr-accent-strong` | `#3730a3` | Indigo Ink 800 | **NEW** — primary-button hover/active (no opacity fades) |
| Accent soft | `--dr-accent-soft` | `#eef2ff` | Indigo wash | Active/recommended fills, focus ring |
| Positive | `--dr-pos` / `--dr-pos-soft` | `#15803d` / `#f0fdf4` | Approve | Approve status, positive sentiment |
| Negative | `--dr-neg` / `--dr-neg-soft` | `#b91c1c` / `#fef2f2` | Block | Block/error status, errors |
| Risk | `--dr-risk` / `--dr-risk-soft` | `#b45309` / `#fffbeb` | Caution | Risk, "request changes", warnings |

**NEW shape/depth tokens** (flat only — no glow, no colored shadows):
`--dr-radius-sm: 8px` (controls, chips) · `--dr-radius: 12px` (cards) · `--dr-radius-lg: 16px`
(frames, modals) · `--dr-shadow-sm: 0 1px 2px rgba(15,23,42,.06)` (the only shadow — a hairline
lift, used sparingly on the active tab and raised menus).

**Banned under `.decision-room-root`** (brief C1, non-negotiable): gradients, `backdrop-filter`
/ glass, glow shadows (`box-shadow` with color + large blur), dark surfaces, any second accent.

---

## 2. Type scale — the refresh's one aesthetic risk

Two families are already loaded in `layout.tsx`: **Outfit** (`--font-outfit`, geometric display)
and **Inter** (`--font-inter`, body/UI). Until now the room used Inter for everything and Outfit
nowhere. The refresh spends its boldness on **typography**: Outfit appears in exactly two places
as a genuine display voice; everything else is disciplined Inter.

Font tokens (defined on `.decision-room-root`):
- `--dr-font-sans` → Inter stack. Default for all UI, body, labels, tables.
- `--dr-font-display` → Outfit stack. **Reserved** for the decision question and the room title.

### 2.1 Roles

| Role | Family | Size | Weight | Tracking | Where |
|---|---|---|---|---|---|
| **Display** (signature) | Outfit | `clamp(19px, 2.2vw, 24px)` | 600 | −0.01em | `.dr-brief-question` — the decision question, and only this |
| **Title** | Outfit | 17px | 600 | −0.01em | `.dr-topbar-title` — the room title |
| Heading | Inter | 14–15px | 600 | 0 | Card/section headings (`.dr-heading`, `.dr-topbar-*` sub) |
| Lead | Inter | `clamp(16px, 1.6vw, 18px)` | 450 | 0 | `.dr-brief-bluf` — the bottom-line lead paragraph |
| Body | Inter | 14px / 1.5 | 400 | 0 | Default text |
| Body strong | Inter | 14px | 600 | 0 | Emphasis, names |
| Body small | Inter | 13px | 400 | 0 | Table cells, card bodies, secondary rows |
| Meta | Inter | 12px | 400–600 | 0 | Timestamps, chip text, captions, roles |
| **Eyebrow** (true eyebrows only) | Inter | 11px | 700 | 0.06–0.08em, uppercase | See 2.2 |
| Micro / count | Inter | 11px **(hard floor)** | 700 | ≤0.03em | Count pills, badges |

### 2.2 The uppercase rule — fixing the micro-label disease

The pre-refresh CSS scattered 9–11px **uppercase letter-spaced** labels across chips, badges,
metas, and captions. Uppercase stopped meaning anything because everything was uppercase.

Two rules going forward:

1. **11px is the floor.** Nothing renders below 11px — no 9px badges, no 10px metas. (The
   refresh already raised every sub-11px declaration.)
2. **Uppercase is reserved for true eyebrows** — a short kicker that *labels a whole region*:
   the "Decision" eyebrow, section eyebrows, review-group headers, the doc-list header, axis
   titles. It is **not** for inline meta (timestamps, roles, chip text, anchor kinds) or for
   sentence-like content. When you write **new** copy or a new component: metas and tags are
   **sentence case**, not uppercase. Reach for an eyebrow only when you're labeling a section.

(Existing categorical status badges kept their uppercase transform at 11px to avoid casing
regressions from data-driven text; new badges should follow the sentence-case default instead.)

---

## 3. Spacing & shape rhythm

- **4px base grid.** Steps: 4 · 8 · 12 · 16 · 20 · 24. Card padding `16px 18px`; panel/modal
  padding `20px 22px`; tight rows `8–12px`.
- **Radius:** controls/chips `--dr-radius-sm` (8px), cards `--dr-radius` (12px), frames & modals
  `--dr-radius-lg` (16px), pills `999px`. Don't invent new radii.
- **Borders do the work shadows used to.** Separation comes from hairlines and solid fills, not
  elevation. `--dr-shadow-sm` is the single permitted lift and appears only on the active tab and
  transient raised surfaces (menus/toasts). Everything else is flat.
- **Line length:** cap reading measures at ~60–66ch (`max-width`) so BLUF/thesis prose stays
  scannable.

---

## 4. Signature element — the Decision block

The room's memorable moment is the **BLUF → Decision** pairing at the top of the Brief. It earns
attention through *type scale and a single flat spine*, never through effects.

```
┌───────────────────────────────────────────────┐
│  Bottom line, set as a calm lead paragraph      │   .dr-brief-bluf  (Inter lead, ~17px)
│  in one or two sentences. Quiet, wide measure.  │
│                                                 │
│ ▌ DECISION                                      │   .dr-eyebrow (11px, uppercase, accent)
│ ▌                                               │   .dr-brief-decision — accent-soft fill,
│ ▌ Should we ship the paid tier in Q3, or        │       4px accent LEFT SPINE, hairline box
│ ▌ hold for the enterprise contract?             │   .dr-brief-question (OUTFIT display,
│ ▌                                               │       clamp 19–24px, balanced wrap)
│ ▌ [ Recommended: Ship Q3 ]  · grounding badge   │
└───────────────────────────────────────────────┘
```

Rules for this block:
- The **question is the only Outfit display headline in the room** — a deliberate scale jump
  from the surrounding 13–14px UI. `text-wrap: balance`, tight tracking, `--dr-ink`.
- The decision box is a flat `--dr-accent-soft` fill with a **4px `--dr-accent` left spine** and
  a hairline border. The spine is the "marginalia mark" — it reads as *this is the ask* without a
  gradient, glow, or icon.
- The BLUF is a lead paragraph (not boxed): larger and lighter than body, sitting just above the
  decision box like a dek above a headline.
- No star glyphs, no watermark, no accent gradient (kill everything the legacy `.vcd-bluf` did).

Later agents: do not add a competing "hero." This is the hero.

---

## 5. Motion

Calm and functional. Motion confirms a state change; it never announces itself.

- **Allowed:** 0.15s ease transitions on `color`, `background`, `border-color`, `opacity`,
  `outline-color`, `box-shadow`, `transform`. Toasts enter with a 0.18s fade + 6px rise.
- **Never:** looping/ambient animation, parallax, shimmer, scale-on-hover of cards, entrance
  choreography beyond a single fade. Compositor properties only.
- **Reduced motion is first-class.** Every transition/animation is wrapped by
  `@media (prefers-reduced-motion: reduce)` in `decision-room.css`, which zeroes durations. The
  room is complete and correct when perfectly still.

---

## 6. Copy rules

Follow the frontend-design writing guidance and §10 vocabulary.

- **Vocabulary:** Strategy Doc · Decision Room · Visual Brief · Review · **Decision status**
  (never "Alignment Sign-off Verdicts"). Empty state: **"Import your first strategy memo."**
- **Sentence case** for everything except true eyebrows (see 2.2). Buttons, labels, headings,
  toasts — all sentence case.
- **Active voice, names the outcome.** A control says what happens: "Import memo", "Post
  comment", "Save changes" — not "Submit". The action keeps its name through the flow: the
  button that says "Publish" produces a toast that says "Published."
- **Errors explain the fix, in the interface's voice.** Not "Something went wrong." Instead
  "Couldn't import the memo — check the file is .docx or .md and try again." No apologies, never
  vague about what happened.
- **Empty states are invitations to act**, with the primary action right there.

---

## 7. Foundation primitives (in `decision-room.css`, "FOUNDATION (Task A)" section)

These are the shared building blocks. Use them; don't re-roll bespoke buttons/inputs per feature.

| Class | Use |
|---|---|
| `.dr-btn` | Base button. Compose with one variant below. Has hover / active / `:focus-visible` / `:disabled`. |
| `.dr-btn-primary` | The one primary action per view — Indigo Ink fill, white text (hover → `--dr-accent-strong`). |
| `.dr-btn-secondary` | Neutral action — Paper fill, hairline border, ink text. |
| `.dr-btn-ghost` | Low-emphasis/inline action — transparent, tints to Desk on hover. |
| `.dr-btn-danger` | Destructive confirm — Block fill, white text. Use sparingly. |
| `.dr-btn-sm` | Size modifier for compact rows. |
| `.dr-input` | Text input — consistent hairline + accent focus ring. |
| `.dr-textarea` | Multiline input; vertical resize; same focus ring. |
| `.dr-select` | Native select (pre-existing; focus ring standardized). |
| `.dr-modal-scrim` | Fixed dim backdrop behind a modal (pre-existing; extended). |
| `.dr-modal` | Modal panel — Paper, hairline, `--dr-radius-lg` (pre-existing; extended). |
| `.dr-modal-header` | Modal header band — Desk fill, hairline base, padded title row (extended). |
| `.dr-modal-title` | Modal heading text. |
| `.dr-modal-close` | Header close (×) button. |
| `.dr-modal-body` | Scrollable modal content region with standard padding. |
| `.dr-modal-footer` | Right-aligned action row, hairline top. |
| `.dr-toast-region` | Fixed toast stack (top-right). |
| `.dr-toast` | A single calm notice; compose with a variant. |
| `.dr-toast-success` / `.dr-toast-error` | Semantic variants (left spine + icon color). |
| `.dr-toast-close` | Toast dismiss button. |
| `.dr-skeleton` | Flat loading placeholder (opacity pulse, **no shimmer gradient**). |
| `.dr-skeleton-text` / `.dr-skeleton-block` | Skeleton shape modifiers. |

Focus: every interactive `dr-*` element shows a `2px --dr-accent` outline at `2px` offset on
`:focus-visible` (keyboard only). This is the room-wide focus convention — match it in new work.

---

## 8. Checklist for Tasks B–E

- Use the tokens; never hardcode a hex that a token already names.
- No gradient / glass / glow / dark surface / second accent under `.decision-room-root`.
- Reach for the primitives in §7 before writing new button/input/modal CSS.
- Outfit only for the decision question and room title. Everything else Inter.
- 11px floor; uppercase only for true eyebrows; sentence-case copy.
- Every new transition/animation is covered by the reduced-motion guard.
- Every new interactive element has a visible `:focus-visible` outline and works to mobile.
