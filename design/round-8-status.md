# Round 8 status — Glass room

Updated 9 Dec 2026 on branch `design/round-8` (checkpoint requested by owner after post-Pass-3 live review).

## 1. Where it stands
The initial Round 8 revision (`1833781`) is committed and verified on `design/round-8` (4 widths tested in headless Chrome, 3 `design-critic` passes at `6/10`). On live inspection, the owner raised concrete usability and UX defects (detailed in §4 below): Tasks cards/columns chopping off horizontally, `See the evidence` not working, Decisions needing a clearer all-decisions overview with explicit `Decision` labeling/grouping and navigation back from detail, Messages needing 30-day search/filtering/date-jump for humans, the top-left room control looking like a dropdown rather than a carousel trigger, small carousel room cards, and expanding liquid-glass micro-interactions across more controls. Per the owner's instruction, this checkpoint preserves the clean working state on `design/round-8` so the next builder can pick up cold from §7.

## 2. Checklist

| Item | Status | Evidence |
|---|---|---|
| Plain words, few words (no "check") | Done | Regex check in Chrome across Pro launch and Leads returned 0 hits for `check`/`checks`; promises read as `"Rethink if churn passes 4% · now 4.6%"` and `"Revisit 5 Mar if EU buyers reject euro pricing"`. |
| "Needs you" not a layer on top of Decisions | Done | First full-width band inside the solid Decisions sheet (`#fffdf9` over `#f8f5ef`), compressing to 1-line confirmation + Undo toast when acted on. **Open bug from owner:** `See the evidence` link failed to open/scroll cleanly when clicked. |
| Label the Leads room clearly | Done | Top-left room button displays `Acme / Leads · Humans only`, and headers show `"Off-limits for AI"`. |
| Leads readability & solid reading sheets | Done | All reading content sits on solid `#f8f5ef` sheets (`r8-1440-leads.jpg`). |
| Intuitive room navigation (3D room ring in hallway) | Partly | 8-room 3D ring over `corridor.jpg` works with drag/wheel/arrows/filter/list fallback, **but** owner noted top-left control still looks like a dropdown (`▾`) rather than a carousel trigger and room cards (`300px`) feel too small. |
| Decisions overview, grouping, labeling, & detail navigation | Partly | Slim tabs (`<=3`) and stepped 3D arc (`4+`) exist, **but** owner flagged: need a main Decisions overview where all decisions are clearly grouped/separated, explicitly labeled as decisions (e.g. `Decision` badge), and easy to navigate between overview and detail. |
| Tasks layout (no horizontal chopping) | Partly | Centered 3 lanes, **but** owner's screenshot showed `fitLanes()` / grid columns clipping card titles and `Claim` buttons horizontally (e.g. `"Label sample items clearly in th"`). |
| Messages 30-day human findability | Not started | Current Messages view is a chronological feed + composer only; owner asked how a human finds the right message over 30 days (needs search, filters, date/decision jumps, and expandable threads). |
| Liquid-glass kit + broader micro-interactions | Partly | Real `liquid-glass-ui` island (`lab/bundle/glass-island.{js,css}`) mounts `GlassTabs` and `GlassLayer` buttons; owner asked to bring liquid-glass micro-interactions to more elements across the UI. |
| Panel sizing & architecture alignment | Done | Panels sit below ceiling light strip on desktop (`--stage-top: 108px`), full-bleed plate behind solid cards on `390px`. |

## 3. Decisions made
- **Room picker setting:** Used `corridor.jpg` as the calm hallway backdrop for the 3D room ring, with an opaque `#f8f5ef` reading strip on each card and distinct architectural plate crops per room (`PL` map).
- **"Needs you" placement:** Chose option **(a)** — first full-width band inside the Decisions sheet.
- **Liquid-glass kit path:** Built the **real `liquid-glass-ui` kit** in `design/directions/glass-room/lab/` (Vite + React 19 + Tailwind 4 + `@ui-sdk/core@0.1.0-beta.13` + `@ui-sdk/react@0.1.0-beta.13`, keeping verbatim files + `LICENSE` under `lab/src/liquid-glass/`). Used `GlassTabs` for the bottom view switcher and `GlassLayer` (`material="tinted"`, low-halo matte optics) in `island.tsx` for the primary/secondary decision buttons, paired with JS `Spring` physics for ring, arc, toast, popover, and composer swell.
- **Revisit promise wording:** Replaced `"Check failed ..."` / `"Next check ..."` with `"Rethink if <condition> · now <value>"` and `"Revisit <date> if <condition>"`. Replaced `"Holding"` in Leads with `"Settled"`.
- **EU billing expansion:** Expanded `EU billing` from 3 to 5 decisions (matching `sketch-r8.html`) so both `<=3` and `4+` decision rooms exist in the sample.

## 4. Owner feedback received
- **9 Dec 2026 (initial Round 8 brief, `design/handoff-round-8.md`):**
  - *"I agree with all the real gaps that the critic found. We have to fix those."*
  - *"It has to be in very simple language, which people can understand. At the same time, not like a bomb, cluttering the screen with words."*
  - *"Needs you is opening as a layer on top of decisions. Maybe that could be fixed."*
  - *"If you look at the leads-only room, maybe we label it more clearly as 'humans only' or something, or 'off-limits for AI.' In that room, because of the ceiling texture, that whole transparency or translucency was not very effective, as I could not read through properly."*
  - *"we land in an elevator and we can just press the button for a particular room. The elevator panel could show all the rooms"* + `carousel-3d` & liquid-glass interactions.
- **9 Dec 2026, 14:54 (post-Pass-3 live inspection — TO DO NEXT):**
  - *"Tasks are getting chopped off. See the evidence link is not working. Way to navigate to the main decisions panel where all the decisions are laid out"*
  - *"Also need a better interface and a UI/UX for seeing all the decisions. They should be cleanly grouped or separated. I'm not able to understand which is a decision. It has to be either labelled as DE or something but this doesn't work."*
  - *"Messages is not very intuitive. What happens if the messages grow over a period of 30 days? How do I find the right message? Is it just for writing? How do we manage the growing list of messages and then identify or get to the right message? Because otherwise we are just optimised for the agents and not humans."*
  - *"The top-left navigation just says, again, like a dropdown. Why don't you make it more intuitive that it's a carousel? The carousel rooms: the cards, are they right-sized and do they contain all the information? Feel like they are a little too small. We could easily make them bigger."*
  - *"Decisions, obviously, we need to rethink. Also everything that is part of the liquid glass effect: I see some buttons have liquid glass. See what else could benefit from those micro-interactions and micro-animations, which would make this truly a delightful experience and also very easy to follow and intuitive."*

## 5. Critic scores
- **9 Dec 2026 — Pass 1:** `6/10`
- **9 Dec 2026 — Pass 2:** `6/10`
- **9 Dec 2026 — Pass 3:** `6/10`
- **Top three open gaps from Pass 3:**
  1. Decisions uses two navigation modes (`Pro launch` slim tabs vs `EU billing` stepped 3D arc) — and the owner independently asked to rethink Decisions so all decisions are cleanly laid out, grouped, labeled, and easy to navigate between overview and detail.
  2. Hallway room thumbnails share conference-room plates (`pro-launch`, `onboarding`, `eu-billing`, `hiring-2`); owner also wants bigger room cards with fuller info and a carousel trigger instead of a dropdown look.
  3. On `390px`, the top of the Decisions card sits close to the horizontal ceiling light strip in `pro-launch.jpg`.

## 6. Not verified
- Real mobile Safari / Firefox / physical touch devices (tested in headless Google Chrome only).
- Screen-reader walkthrough (VoiceOver / NVDA) and keyboard-only full tab traversal in `List view`.
- `prefers-reduced-motion: reduce` visual capture.
- `12+` room overflow auto-switching into `List view` (sample set has 8 rooms).

## 7. Next steps
1. **Fix `Tasks` horizontal clipping (`fitLanes` + `.tk-t`):** Make `.lanes` wrap task titles cleanly (`white-space: normal`, 2 lines max) and reserve right padding/flex layout for `.claim` buttons instead of `position: absolute` overlapping text inside narrow columns (`minmax(0, 1fr)`).
2. **Fix `See the evidence` click path:** Debug why clicking `[data-act="link"]` in `Pro launch` failed to expand/scroll `#evidence` (check `seeEvidence()` when `state.evOpen` toggles inside `#decScroll` and ensure `details.ev` opens, fits, and scrolls into view — or highlights the evidence block cleanly).
3. **Rethink `Decisions` UI/UX (Overview + Detail navigation + clear `Decision` badges/grouping):**
   - Provide a clear **All decisions** overview panel (grouped cleanly into **Needs your look**, **Open questions**, and **Agreed / Settled**) where every item is explicitly badged (e.g. `Decision` / `D-1` or `Question` pill, plain status dot, promise line, options summary) so a reader immediately knows what is a decision.
   - Clicking a decision opens its full detail view with an unmistakable **`← All decisions`** back pill/bar (and allow switching directly between decisions).
4. **Make `Messages` built for humans over 30 days:**
   - Add realistic 30-day multi-week sample data (`Today`, `Yesterday`, `This week`, `Earlier in Feb`, `January`).
   - Add a compact **search bar** (`Find a message, person, or decision…`), **filter pills** using liquid-glass `GlassTabs` (`All`, `People`, `Decisions`, `Unread / Alerts` or `Alerts`), and a **date/milestone jump** strip so humans can jump to any day or isolate human messages from agent chatter without scrolling 30 days of logs.
5. **Improve the Room Carousel trigger & enlarge Carousel cards:**
   - Remove the dropdown caret (`▾`) from `#roomBtn`; replace it with an explicit **carousel / rooms trigger** (e.g. mini stacked-card / carousel icon + `"All rooms"` pill or `"Switch room"` cue) so it clearly reads as opening the room carousel rather than a dropdown.
   - Enlarge `.rc` cards in the 3D ring (`~380–420 px` wide on desktop, taller photo + clear stats: room name, attention dot, `Humans only` mark, open decisions count, open tasks count, latest update/people discs, and crisp `Enter room →` CTA).
6. **Expand `liquid-glass-ui` micro-interactions:**
   - Extend `lab/src/island.tsx` to provide compact `GlassTabs` (for Messages filter pills / Decisions group filter), `GlassLayer` on `Claim`, `Post`, `All decisions` back pill, Task detail action button, and springy hover/press/open micro-animations on decision cards and evidence accordions. Rebuild with `cd design/directions/glass-room/lab && npm run build`.
7. **Re-test at `1440`, `1024`, `800`, `390` in Chrome, run a fresh `design-critic` pass, update `design/review/round-8/` and this file, and push `design/round-8`.**

## Update: round 8b (9 Dec 2026, orchestrator)
- `2d8716c` glass island API: `renderButton` (quiet, sm, icons), `renderFilter`, `renderSearch`, `springy`; demo at `design/directions/glass-room/lab/demo.html`; bundle 135 KB gzip.
- `2f68d03` page: tasks no longer clip (2-line titles, Claim in the card footer, lanes stack below 900 px); "See the evidence" opens and scrolls to the evidence; Decisions is one model in every room (All decisions grouped into Needs you, Open questions, Agreed; each card says "Decision"; detail with "← All decisions" and previous/next); Messages has 30 days of sample history, search, filters (All, People, Decisions & tasks, Mentions of you), a date jump strip and links to decisions and tasks; the room trigger reads "All rooms" with a rooms glyph; ring cards are bigger with counts, latest update, people and "Enter room →"; glass controls and springs wired with plain fallbacks.
- Review shots refreshed in `design/review/round-8/` (r8b-*).
- Not verified: spring feel by eye, touch, Safari/Firefox, reduced motion, screen readers; 30-day messages exist for Pro launch only; at 390 the filter row scrolls without a visible hint. No critic pass yet on 8b.

### Critic on round 8b (9 Dec 2026): 6.5/10
Top gaps:
1. The panel's size and place change on every tab, so it jumps. One stable frame seated on the back wall was asked for. This conflicts with the round-7 critic, which asked for a different footprint per view; the owner decides.
2. Room ring: the side cards are skewed and unreadable, ghost rectangles show, the room photos look alike, and the screen carries too much explanation.
3. Messages: two chip systems, a heavy search focus ring, search hits that look like mentions, a repeated "Pricing" chip, a clipped sticky date, and a dead Post button.
4. Decisions: the critic asks to drop "◇ Decision" on every card; kept for now because the owner asked for it. Also: make the item that needs you the headline, show open questions as plain rows, keep one title per decision across views, and replace the options' broken-radio look.
5. Tasks: the redundant "Open" inside cards, a weak Claim button, columns that run past their cards, and "Open" versus "Unclaimed" wording; AIs need a consistent small mark.
6. Phone: the photo is a leftover strip; links and buttons wrap awkwardly.
7. Leads: urgency is signalled four times; the "Leads" tag is styled differently; the type scale is flat.

## Round 8c (9 Dec 2026, fix pass)
Changed: all 11 items of the brief in `directions/glass-room/index.html` (see its README "Round 8c"); island labels now say "Waiting on you" and the switcher dot has a white ring (`lab/src`, bundle rebuilt). Messages use a plain search bar plus a page-owned Filter popover (the island search and filter tabs are no longer mounted). Claim and Post are plain buttons.
Checked with real clicks in headless Chrome at 1440, 1024, 800 and 390: panel morph (top edge fixed at 132 px, width and height spring, 2 px overshoot measured), ring, list, room trigger, people sheet with 12 people, stance with Concern note, filter token and search, Claim, Waiting on you agree and Undo, Leads. No console errors, no horizontal overflow.
Not verified: critic pass on 8c, touch, Safari/Firefox, screen readers, reduced-motion capture, island buttons in the band at 390 under real touch, phone photo crop for every room (tuned for Pro launch; other rooms use the same crop).
Review shots: `design/review/round-8/` (9 JPEG, 1.7 MB); copies in `directions/glass-room/shots/`.

## Round 8d (9 Dec 2026, glass room fix pass)
Changed: all 9 items of the 8d brief in `directions/glass-room/index.html` (see its README "Round 8d"). Initials fixed (discs no longer overlap), people popover narrower and centred over a scrim where it would cover the panel, stance as words with nothing preselected, evidence For green and Against red with red otherwise only the "Waiting on you" marker, "Humans only" once, one-row Messages header and the composer with Post inside the field, Tasks A and B (switch "Tasks: A list / B by person" in the option switcher, `?tasks=b`), a deeper ring with 12 distinct photos, a 24-icon library with Change icon and Change photo (kept in localStorage), full "Enter room" on every card, and glass search with filter tokens, Filter popover, Claim and Post restored by extending the island (`renderSearch`, `renderButton` disabled, new `renderPopover`).
Checked with real clicks in Chrome at 1440, 1024, 800 and 390: ring cards (every card's "Enter room" inside its card at every width), Change icon and Change photo (including the photo swap), panel morph, people popover (open at 1440 and 1024), setting and changing a stance, evidence colours, search with a filter token, Filter popover, Claim, Post, Tasks A and B, Leads. A scripted pass (headless Chrome) ran the same flows with the island bundle blocked and with it on: no console errors, no horizontal overflow at 390 and 1024.
Not verified: critic pass on 8d, touch, Safari/Firefox, screen readers, reduced-motion capture, drag to turn the ring with the Change popover open, the glass popover over a busy backdrop on a real GPU (headless uses SwiftShader), a thirteenth room (second floor is a rule in the README, not built), phone ring depth (the phone shows one card, so it stays flat by design). The Messages header wraps to two rows below 900 px by design (title row, then the search row).
Review shots: `design/review/round-8/` (10 JPEG, 1.9 MB); PNG originals in `directions/glass-room/shots/` (gitignored).

## Round 8f (9 Dec 2026, last short design pass)
Changed: the six items of the 8f brief in `directions/glass-room/index.html` and the island CSS (`lab/src/island.css`, bundle rebuilt; see README "Round 8f").
1. Decision: slim reopen banner above the decision that folds after you act; title is the largest type; "Cut" only.
2. Leads: open unmarked; "Settled" and "Rethink proposed" muted; "Waiting on you" keeps the red dot; no solid pills.
3. Messages: opaque date header with hard edge; regular body, bold names; @mentions plain ink; header stable while searching (a class name clash, `q`, shifted it; now `srch`). The header tag is the message count ("54 messages"), not the room name, to follow item 6.
4. Change picker: all 12 photos in a 4-column grid; "More icons" excludes the suggested five; pointer on the popover edge nearest "Change".
5. Ring: real perspective turn, two cards visible on each side, "Enter room" a light auto-width pill.
6. 390: one-row ring header with filter icon, taller card, neighbour slivers, 2 discs plus count, "All rooms" label, no room name in panel headers (Decisions and Tasks headers carry no tag; Leads shows "Humans only").
Checked with real clicks in Chrome (headless) at 1440, 1024, 800 and 390: decision before and after acting, Leads, Messages scrolled and searching, Tasks, Change picker, ring turn (mid-turn frame) and phone ring and decision. Console and horizontal overflow at each width with the island bundle on and blocked: no errors beyond the two blocked requests; no overflow.
Not verified: critic pass on 8f, touch, Safari, Firefox, screen readers, real GPU rendering, portrait tablets, the Change picker while dragging the ring, the fold animation under reduced motion. On phones the Change picker still scrolls inside (a fade shows it). The first four room photos still look alike.
Review shots: `design/review/round-8/` (10 JPEG `r8f-*`, 1.9 MB); PNG originals in `directions/glass-room/shots/` (gitignored).

## 8. How to run
- Rebuild the liquid-glass React island (when editing `design/directions/glass-room/lab/src/`):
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
- `040c515` design: add round-8 checkpoint status

### Critic on round 8c (9 Dec 2026): 6.5/10
Real defects to fix next:
- Maya shows as "MC" in the top bar but "MO" elsewhere.
- The People popover clips the decision panel's button ("Ask for ch").
- Dividers in the People list are uneven.
- In the stance row, badges overlap the initials, and "Not yet" shows as selected by default. It should start unselected, and stances should read as words ("Dev agreed").
- Red is used too often: folded corners, a tab dot, a pink chip, red "!" tiles. Keep one marker plus the words "Waiting on you".
- Leads says "humans only" three times; say it once.
- The Messages header is crowded when search is active.
- The composer label is clumsy, and Post floats outside the field.
- Tasks has three levels of boxes; use rows with dividers and put Claim inline.
- The ring sentence explains too much. Make the ring read as 3D: smaller, set-back side cards.
- Search, filter, Claim and Post fell back to plain controls in 8c and should use the glass kit again.

Kept against the critic (owner decisions): a panel size per view, now with a smooth morph; room icons instead of a new photo per room.

## Critic on round 8d (9 Dec 2026)
Score: 7/10 (up from 6.5). Gaps, biggest first:
1. Ring side cards show full content skewed in perspective, so small text looks sheared. Side cards: photo plus room name only, dimmed; only the front card has a button.
2. "Change" competes with "Enter room", and its popover covers the card. The 24-icon grid reads generic. Move editing to a quiet overflow item; show photos as larger swatches below the card.
3. Room view: panels float with empty room below (Tasks), and the ceiling light strip grazes the panel's top edge. Align the panel to the photo's architecture.
4. Decision: "Waiting on you" stays after "You agreed"; "See the evidence" duplicates the evidence expander; the helper sentence about AI stances can go; the sparkle glyph for agents reads machine-made.
5. Tasks: rows repeat their group's status; Done rows are struck through and labelled; an empty "Yours" takes the top slot; the assignee column floats. Right-align assignee and due date.
6. Messages: a half-cut avatar under the sticky date divider (clipping bug); the search focus outline is heavier than other controls; disabled Post looks broken; "36 AI and system items hidden" hides the product's core by default.
7. Leads shows the lock three times; repeated room chips; open and settled pills have equal weight. At 390: an orphan "4%).", the ring loses its title, the tab bar crowds the right edge.
Owner decisions kept against the critic: icon library with a Change control (the owner asked for it), a panel size per view.

## Round 8e (9 Dec 2026, glass room fix pass)
Changed: all 7 items of the 8e brief in `directions/glass-room/index.html` and the island (`lab/src`, bundle rebuilt); see its README "Round 8e". Ring side cards show photo, room icon and name only (content fades in on the front card). The Change picker opens beside the card (right, then left) at 1440 and 1024, or docks below with the ring lifted at 800 and 390; photo row first, five suggested icons, "All icons" behind a link. The shared panel top edge is `clamp(150px, 13.7vw, 236px)` (198 px at 1440, 150 px at 1024); Tasks and Leads reach down to the stage bottom. Agreeing or raising a concern ends "Waiting on you" everywhere (pill, band, switcher, ring card, Leads). "See the evidence", the AI-stance sentence and the sparkle glyph are gone. Tasks is layout A only. Messages: fade under the sticky date label, soft search focus, lighter-black disabled Post, no "hidden" bar. Leads: one lock (the room icon in the trigger), dimmed repeat chips, Open question emphasised, every row has a status. 390: balanced wrapping, short ring title, tighter tab labels. Also fixed: `fit()` counted rows inside a closed evidence expander, so the decision body could end mid-row.
Checked with real clicks in Chrome (headless) at 1440, 1024, 800 and 390: ring turn (content fades; mid-turn frame at 0.45), Change picker placement at all four widths (never over the card's photo or title), picking an icon and opening "All icons", panel top against all 12 photos at 1440 and 1024 (and 1280 and 1920 by eye), agreeing on a decision (pill, band, switcher label, ring card, Leads), concern with note, Tasks rows and Claim, Done section, Messages scroll, search focus, Post disabled and enabled, Leads (log and notes). A scripted pass with the island bundle on and blocked: no console errors (the only errors with the bundle blocked are the two blocked requests), no horizontal overflow at any width. An orphan-word scan at 390 and 800 over Decisions, Tasks and every room's overview found none.
Not verified: critic pass on 8e, touch, Safari and Firefox, screen readers, reduced-motion capture, real GPU rendering of the glass (headless uses SwiftShader; the "Enter room" button looks slightly smeared there), portrait tablets (for example 1024 x 1366, where the photo scale differs), a very short window (the panel gets short below about 700 px tall), the Change picker while dragging the ring. The "Waiting on you" dot stays beside the name on side cards (a decision: it is the one marker that says which room waits). The sticky date label uses a fade, not a hard mask, so a line of text can show faintly just below it.
Review shots: `design/review/round-8/` (10 JPEG `r8e-*`, 1.4 MB); PNG originals in `directions/glass-room/shots/` (gitignored).

## Critic on round 8e (9 Dec 2026)
Score: 7/10 (same as 8d). It praised the photos, the restraint, the single red signal and the tab bar.
Real defects to fix next:
- Decision view: the "Reopen Pricing?" request and the decision it acts on have equal weight. Make the request a slim banner attached to the decision; the decision title is the largest type. Strikethrough plus "Cut" says the same thing twice.
- Leads: solid black "Open question" pills shout the default state. Leave open items unmarked; mark only settled or waiting.
- Messages: the date header needs a hard, opaque edge (the 8e fade looks muddy); body text in regular weight, bold only for names; @mentions as plain ink text, no box; the header keeps one layout while searching.
- Change picker: the third photo thumbnail is cut off; "Suggested" icons repeat in the full grid; anchor the popover to its trigger.
- Ring: side cards look sheared (italic-looking type); show more of the ring receding; lighting and floor shadow should match the hallway; "Enter room" is heavier than the room name.
- 390: ring header wraps with "Hallway" alone; too much ceiling above one card; the people stack is cut off at the right edge; the "All rooms" icon has no label; panels repeat the room name already in the breadcrumb.
Kept against the critic (owner decisions): a panel size per view, green For / red Against, "Change" at its current weight on the front card.
