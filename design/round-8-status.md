# Round 8 status — Glass room

Updated 9 Dec 2026 on branch `design/round-8`.

## 1. Where it stands
Round 8 of the Glass room draft (`design/directions/glass-room/index.html`) is complete, verified with real clicks in headless Google Chrome at `1440`, `1024`, `800`, and `390`, and evaluated across three independent `design-critic` screenshot passes (`6/10`, `6/10`, `6/10`). All owner points and round-7 critic gaps in `design/handoff-round-8.md` §3 and §7 are implemented, and the real `liquid-glass-ui` React 19 / Tailwind 4 / WebGL2 kit from `~/projects/skills-repository` is compiled and mounted via `design/directions/glass-room/lab/`.

## 2. Checklist

| Item | Status | Evidence |
|---|---|---|
| Plain words, few words (no "check") | Done | Regex check in Chrome across Pro launch and Leads returned 0 hits for `check`/`checks`; promises read as `"Rethink if churn passes 4% · now 4.6%"` and `"Revisit 5 Mar if EU buyers reject euro pricing"`; Leads uses `Settled`, `Open question`, `Rethink proposed`. |
| "Needs you" not a layer on top of Decisions | Done | Rendered as the first full-width band inside the solid Decisions sheet (`#fffdf9` over `#f8f5ef`), compressing to a 1-line confirmation + Undo toast when acted on (tested in Chrome at all 4 widths). |
| Label the Leads room clearly | Done | Top-left room button displays `Acme / Leads · 🔒 Humans only`, and headers show `"All rooms, newest first · Off-limits for AI"` / `"Off-limits for AI"`. |
| Leads readability & solid reading sheets | Done | All reading content (Decisions, Stepped Arc cards, Tasks, Messages, Leads log, Notes) sits on solid `#f8f5ef` sheets so background slats/edges never cross text (`r8-1440-leads.jpg`). |
| Intuitive room navigation (3D room ring in hallway) | Done | Clicking the top-left room button or pressing `G` opens the 8-room 3D ring over `corridor.jpg`, with spring drag/wheel/arrow navigation, front-card `Enter →` pill, search filter, and accessible `List view` toggle (`r8-1440-picker.jpg`, `r8-390-picker.jpg`). |
| Stepped decision arc (4+) & slim name row (<=3) | Done | `Pro launch` (2 decisions) renders the slim underlined decision tab bar; `EU billing` (5 decisions) renders the Stepped 3D Decision Arc with compact title-only side previews and one pagination strip (`r8-1440-pro-dec.jpg`, `r8-1440-eu-arc.jpg`). |
| Liquid-glass kit + squishy springs | Done | Real `liquid-glass-ui` island (`lab/bundle/glass-island.{js,css}`) mounts `GlassTabs` (bottom switcher) and `GlassLayer` (decision buttons); `Spring` class drives ring, arc, toast, and popover physics; CSS FLIP drives task claim. |
| Panel sizing & architecture alignment | Done | Panels sit centered below the ceiling light strip on desktop (`--stage-top: 108px`, per-view widths 680–940 px); phone (`390`) runs the photo full-bleed behind solid cards with merged top bar (`r8-390-pro-dec.jpg`). |
| Critic gap 6 & 7 fixes (tally caret, status dots, times, Claim, composer, AI marks) | Done | Evidence caret sits inline beside `"3 for · 2 against"`; Leads statuses use red/open/muted dots + weight; message times vary realistically; `"Claim"` replaces hollow circles; composer reads `"Posting as You (Maya) · with Claude"`; top-right discs reveal AI pips on hover and full details in the popover. |

## 3. Decisions made
- **Room picker setting:** Used `corridor.jpg` as the calm hallway backdrop for the 3D room ring, with an opaque `#f8f5ef` reading strip on each card and distinct architectural plate crops per room (`PL` map) instead of generating new plates.
- **"Needs you" placement:** Chose option **(a)** — first full-width band inside the Decisions sheet, matching the owner's preference against overlapping floating layers.
- **Liquid-glass kit path:** Built the **real `liquid-glass-ui` kit** in `design/directions/glass-room/lab/` (Vite + React 19 + Tailwind 4 + `@ui-sdk/core@0.1.0-beta.13` + `@ui-sdk/react@0.1.0-beta.13`, keeping verbatim files + `LICENSE` under `lab/src/liquid-glass/`). Used `GlassTabs` for the bottom view switcher and `GlassLayer` (`material="tinted"`, low-halo matte optics) in `island.tsx` for the primary/secondary decision buttons, paired with lightweight JS `Spring` physics for 3D ring inertia, stepped arc, toast, popover, and composer swell.
- **Revisit promise wording:** Replaced `"Check failed ..."` / `"Next check ..."` with `"Rethink if <condition> · now <value>"` and `"Revisit <date> if <condition>"`. Replaced `"Holding"` in Leads with `"Settled"`.
- **EU billing expansion:** Expanded `EU billing` from 3 to 5 decisions (matching `sketch-r8.html`) so both the slim name row (`Pro launch`, 2 decisions) and the Stepped 3D Decision Arc (`EU billing`, 5 decisions) are directly demonstrable in the live prototype.

## 4. Owner feedback received
- 9 Dec 2026 (from `design/handoff-round-8.md`):
  - *"I agree with all the real gaps that the critic found. We have to fix those."*
  - *"It has to be in very simple language, which people can understand. At the same time, not like a bomb, cluttering the screen with words."* -> Removed `"check"` everywhere, rewrote promises to ~8 words, trimmed captions.
  - *"Needs you is opening as a layer on top of decisions. Maybe that could be fixed."* -> Moved inside the Decisions panel as the first band.
  - *"If you look at the leads-only room, maybe we label it more clearly as 'humans only' or something, or 'off-limits for AI.' In that room, because of the ceiling texture, that whole transparency or translucency was not very effective, as I could not read through properly."* -> Inline `Humans only` lock in the top bar + `"Off-limits for AI"` in panel headers, with solid `#f8f5ef` reading sheets.
  - *"we land in an elevator and we can just press the button for a particular room. The elevator panel could show all the rooms"* + `carousel-3d` & liquid-glass interactions -> Built the 3D Room Ring in the hallway, the Stepped 3D Decision Arc for 4+ decisions, and the `liquid-glass-ui` island.
  - Logged in `design/decision-log.md`.

## 5. Critic scores
- **9 Dec 2026 — Pass 1:** `6/10` (caught `[hidden]` bug on Leads banner, stepped-arc card bleed-through, glossy button bevels, double panel bezel, avatar disc clipping, stranded `Revisit promise` label, orphaned `G` badge, and red `✕` in Messages).
- **9 Dec 2026 — Pass 2:** `6/10` (caught lingering toast inline opacity across room switches, bottom `Revisit promise` slice, `Agree to reopen` WebGL shadow halo, nested `Humans only` pill in Leads, and rear/side card collisions in the hallway picker).
- **9 Dec 2026 — Pass 3:** `6/10` (score held steady; applied final micro-fixes for Messages left-rail system-dot alignment, `390px` picker side-card hiding + distinct search input, `Tasks` open label, and bottom scroll trim).
- **Top three open gaps from Pass 3:**
  1. Decisions uses two navigation modes (`Pro launch` slim tabs vs. `EU billing` stepped 3D arc) — intentional per the round-8 owner brief (`<=3` vs `4+` decisions).
  2. Hallway room thumbnails share architectural conference-room plates (`pro-launch`, `onboarding`, `eu-billing`, `hiring-2`) even with distinct crops; generating bespoke plates per additional room would differentiate them further.
  3. On `390px`, the top of the Decisions card still sits close to the horizontal ceiling light strip in `pro-launch.jpg`.

## 6. Not verified
- Real mobile Safari / Firefox / physical touch devices (tested in headless Google Chrome desktop + 390×844 viewport emulation only).
- Screen-reader walkthrough (VoiceOver / NVDA) and keyboard-only full tab traversal in `List view`.
- `prefers-reduced-motion: reduce` visual capture in Chrome.
- `12+` room overflow auto-switching into `List view` (verified code path only; current sample set has 8 rooms).

## 7. Next steps
1. Review `design/review/round-8/*.jpg` and live preview (`http://127.0.0.1:4797/directions/glass-room/index.html?clean=1`) with the owner.
2. Decide whether to keep the 2-mode Decisions rule (`<=3` slim tabs vs `4+` stepped arc) or unify after seeing it live.
3. Optionally generate 2–3 distinct architectural plates for `Support`, `Brand refresh`, and `Data platform` using Codex CLI if keeping 8 rooms in the ring.
4. Port the proven `liquid-glass-ui` integration (`GlassTabs`, `GlassLayer`) and solid reading sheet pattern into `web/` (plan task `R4-T2`).

## 8. How to run
- Rebuild the liquid-glass React island (only needed if editing `design/directions/glass-room/lab/src/`):
  ```bash
  cd design/directions/glass-room/lab && npm install && npm run build
  ```
- Serve and preview locally:
  ```bash
  python3 -m http.server 4797 --bind 127.0.0.1 --directory design
  ```
  Open `http://127.0.0.1:4797/directions/glass-room/index.html?clean=1` (add `&noclaim=1` to skip the initial Tasks claim animation).

## 9. Commits
- `176a775` design: round-8 handoff brief (owner feedback plus round-7 critique)
- `140c3e7` design: room ring, decision arc and springy liquid-glass interactions in the plan and handoff
- `f67e08d` design: round-8 sketch of the room ring, decision arc and liquid-glass interactions
- `e92b72a` design: widen the decision arc in the round-8 sketch
- `a80f4ac` design: handoff checkpoints: status file, branch pushes, review shots
- `1833781` design: Glass room round 8
