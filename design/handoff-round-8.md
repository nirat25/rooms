# Handoff: Glass room, round 8

Written 9 Dec 2026 for the next builder. The owner wants one more design round on the Glass room draft. This file holds everything you need. It merges the owner's feedback with the round-7 design critique.

## 1. Where things are

| What | Where |
|---|---|
| The draft to revise | `design/directions/glass-room/index.html` (one self-contained file) and its `README.md`, which describes round 7 in detail |
| Room photos (plates) | `design/directions/glass-office/plates/`: `pro-launch.jpg`, `onboarding.jpg`, `eu-billing.jpg`, `hiring-2.jpg` (Hiring), `hiring.jpg` (used for Leads), `corridor.jpg` |
| Sample data | `design/directions/shared/room-content.js` (do not edit; the draft adds its own extra sample content) |
| Design history and owner rules | `design/decision-log.md`. Read "Round 6" to the end. The owner's exact words are quoted there. |
| Product plan | `docs/rooms-plan.md` (§3 product rules and anti-scope) |
| Project rules | `CLAUDE.md` at the repo root (local file) |
| Local preview | `python3 -m http.server 4797 --bind 127.0.0.1 --directory design`, then open `http://127.0.0.1:4797/directions/glass-room/index.html?clean=1`. `?clean=1` hides the option switcher, and `?noclaim` skips the automatic claim animation. |
| Round-7 screenshots | Not in git (the `shots/` folders are gitignored). Retake them yourself. |

**Product in one paragraph.** Rooms is one shared place per project. A small team and each teammate's own AI post messages, tasks, evidence and decisions there. The AIs include Claude, ChatGPT, Codex, Cursor, Claude Code and Gemini, on different machines. People read the room; agents read and write it over MCP. "Leads" is a people-only room: no AI can find, read or write it (plan task R2-T9).

## 2. What the owner likes (keep it)

- **Layout:** one panel at a time, picked from the bottom switcher (Decisions · Tasks · Messages), with the calm room photo visible and sharp around it.
- **Tasks:** the three lanes, Open, In progress and Done.
- **Leads:** the decision log, with only the failed item in red.
- **Look:** one red for "needs you", a restrained warm palette, black pill buttons, and the Figtree type.
- **Room walk:** the walk between rooms through the corridor.
- **Initials:** two initials from first and last name (Maya Okafor is "MO"). This is an owner decision; the critic disagreed, and the owner's choice stands.

## 3. What to change

The owner said: "I agree with all the real gaps that the critic found. We have to fix those." His own points come first.

### Owner's points

1. **Plain words, few words.** The owner cannot tell what "check" means: "It has to be in very simple language, which people can understand. At the same time, not like a bomb, cluttering the screen with words."
   - Remove the word "check" from the interface.
   - A check is a promise made with a decision: "we revisit this if X happens by date Y". Show it as that promise and its result, in one short line.
   - Examples: "Rethink if churn passes 4% · now 4.6%" or "Churn went past 4% (4.6%)". When nothing has happened yet: "Revisit on 1 Mar if churn passes 4%".
   - Use one consistent pattern everywhere. Keep each line to about 8 words.
   - Apply the same test to every label: status words, captions and buttons. "Holding" in the Leads log is unclear, so replace it. Open decisions read as questions ("Charge in euros with VAT?").
2. **"Needs you" must not be a layer on top of Decisions.** Today it half-overlaps the panel and looks like a stuck-on toast. Pick one approach and make it clean:
   - **(a)** It is the first row of the Decisions panel: a full-width band with the red dot, the question, one reason line, two buttons in a row, and an inline "See the evidence" link.
   - **(b)** It is a clearly separate object in front, with real space between them, and the panel steps back (dimmed and slightly smaller) while it is shown.

   The owner's wording leans towards (a), or towards anything that is not a layer on top.
3. **Label the Leads room clearly.** Use plain words such as "Humans only" or "Off-limits for AI". Say it once, visibly, at room level (for example, a line under the room name), not as a small lock inside a breadcrumb.
4. **Leads readability.** The slatted ceiling in the Leads photo shows through the translucent panel, and the owner "could not read through properly". See critic gap 1 below. Reading text must sit on a solid surface.
5. **Room navigation must be intuitive, not a dropdown.** The owner knows the dropdown scales, but wants it to feel natural. His ideas:
   - **A hall where you see all the rooms.**
   - **An elevator:** "we land in an elevator and we can just press the button for a particular room. The elevator panel could show all the rooms."

   Design a room picker that feels like a place and still scales to many rooms, for example 12 or more. **Decided:** the picker is the 3D ring of room cards described below ("Owner addition"), shown in an elevator lobby or hall. Each room button shows:
   - the room's name;
   - a red dot if it needs you;
   - a "humans only" mark for Leads;
   - at most one short status.

   Pressing a room plays the walk (or a short elevator move) into that room. Keep `[`, `]`, the URL hash and Back working. Make it obvious how to open the picker from any room.
   - You may build the elevator panel or the hall as HTML or CSS glass over a plate.
   - New plates may be generated with the Codex CLI on the owner's ChatGPT subscription. The command is `codex exec --skip-git-repo-check -s workspace-write -C <dir> "<prompt>"`, and the prompt says: use your built-in image generation tool, save one image, no text in the image. The images must match the calm birch-and-beige style.
   - **No paid API generation without asking the owner.**

### Owner addition: a 3D carousel and liquid-glass interactions

The owner shared the shot-library entry `carousel-3d` from `~/projects/skills-repository/video-shotcraft/references/shot-library.json`. In that entry:
- 8 cards sit on a ring that steps 45° at a time.
- Each card faces outward (billboard), so no frame ever shows a mirrored or upside-down card.
- The front card is lit, and a caption under the ring changes with it.
- The camera sits at a slight high angle.
- Its stated use is looping through a set of peers.

The owner asked where it fits ("Don't let me bias you"). He also asked for liquid-glass interactions that stretch and squish. The orchestrator's decisions follow.

**Where the carousel applies**
1. **Room picker: yes. This is the best fit, and it answers owner point 5.**
   - Rooms are peers with no start or end, so a ring suits them.
   - Show the ring in the elevator lobby or hall (a calm plate in the same style), or over the current room with the room dimmed.
   - **Each room card:**
     - It is a liquid-glass card holding a small crop of that room's plate.
     - It shows the room name, the red dot if it needs you, a "Humans only" mark for Leads, and one short status.
   - **Moving the ring:**
     - The ring turns one stop at a time: drag, arrow keys, the scroll wheel, or a click on a side card.
     - Each stop has a soft spring settle.
     - The front card lifts and sharpens, and its status is the caption under the ring.
   - **Entering a room:** Enter or a click on the front card plays the walk into that room.
   - **How you open it:** from any room, with a clear control at the top left (the room name with a ring or lift glyph) and the key `G`.
   - **Scale:** it is built for 3–12 rooms.
     - Above 12, use more than one ring (floors, as in the elevator idea) or a type-to-filter field above the ring.
     - Always offer a plain list for keyboard and screen readers.
   - Keep the rule from the reference: cards face the viewer and are never mirrored.
2. **Decisions: a stepped arc, not a rotating ring, and only when a room has 4 or more decisions.** Reasons:
   - Most rooms have 2–3 decisions, so a ring would be mostly empty.
   - Text on a turning card cannot be read.
   - Decisions have an order: the one that needs you comes first, while a ring makes everything equal.

   Show the current decision flat and fully readable in front, with 1–2 neighbours angled back on each side. Step with arrows or swipe. The card settles flat before its text is read. With 3 or fewer decisions, use the slim name row from critic gap 4.
3. **Tasks and the Leads log: no carousel.** Lanes and lists show state and allow comparison better.

**Liquid-glass interactions (squishy, but legible)**
- **Source:** the repository's kit, documented in `~/projects/skills-repository/animation-graph-designer/references/liquid-glass-ui.md`. Find components with `python3 ~/projects/skills-repository/animation-graph-designer/scripts/find_effects.py "liquid glass tabs" --json`.
  - It provides 20 components, including GlassTabs, GlassButton, the action button, popover, dialog, toast, input, card and the sweep effect.
  - Under the hood: WebGL2 refraction, spring-driven deformation and rim light, with a CSS fallback.
  - It needs React 19, Tailwind 4 and `@ui-sdk/core@0.1.0-beta.13` and `@ui-sdk/react@0.1.0-beta.13`, exactly these versions. `web/` already has React 19 and Tailwind 4, so the real app (plan R4-T2) adopts the kit directly.
- **In this draft:** first try to prove the real kit in a small React island, for example a Vite build inside `design/directions/glass-room/lab/`.
  - Copy only the integration closure of the components you use, keeping the kit's LICENSE and notices.
  - Mount the island for the switcher, the buttons and the room ring's card rims.
  - If the kit will not build within reasonable effort, approximate it in CSS and SVG (backdrop blur, a rim highlight, an SVG displacement lens on hover) with a small spring helper. Say in the report which path you took.
- **Where the squash and stretch goes:**
  - **View switcher:** the selected pill moves like a liquid drop between segments. It stretches toward the target, then settles with one small overshoot.
  - **Buttons:** pressing squashes them slightly wider and shorter, then a spring brings them back.
  - **Claim:** the card stretches toward In progress, lands with a small squash, and the holder's disc pops in.
  - **Popovers and sheets** (people, evidence, task detail): they open from their trigger with a stretch.
  - **"Needs you":** acting on it compresses the row into a one-line confirmation, then it settles into the decision.
  - **Room ring:** cards carry a little inertia wobble, and the front card's rim refracts.
  - **Undo:** it appears as a glass toast.
  - **Composer:** a glass input that swells slightly on focus.
- **Limits:**
  - Deformation stays small: about 6% or less, with one overshoot.
  - Every spring can be interrupted mid-flight.
  - Reduced motion freezes deformation and uses fades.
  - Glass and refraction stay on controls, rims and overlays. Reading text always sits on a solid sheet (critic gap 1).
- **Skills for the motion:** `animation-graph-designer` for the springs and curves, and `motion-choreographer` for the sequence from ring to walk to room.

### Critic gaps from round 7 (all agreed by the owner)

1. **Glass under reading text.** Photo edges show through behind text: the door frame at about x=1070–1090, and the Leads ceiling slats.
   - **Fix:** the reading area is a solid ivory sheet. Translucency stays only on the panel's outer frame or header strip, so no photo edge crosses text.
   - This also follows the project rule: glass only on navigation, tabs, the composer and overlays, never under reading text.
2. **"Needs you" collides with the panel.** This is covered by owner point 2.
3. **The panel is wallpaper-placed.** It has the same 940 px rectangle and the same position in every room and view. The ceiling light line touches the panel's top edge.
   - **Fix:** size each view to its content and place it against the architecture: centred on the back wall, top below the light line, base above the chair backs. Tasks is wide and short, low on the wall. Messages is taller and narrower.
4. **The decision list column is mostly empty** when a room has 2–3 decisions.
   - **Fix:** with 3 or fewer, use a slim row of decision names above the detail (plain text, solid underline for the current one, no codes). Or narrow the list to about 200 px and end it after the last item.
5. **The phone loses the room.** The photo is a 100 px strip, with about 200 px of empty space above the switcher.
   - **Fix:**
     - Run the photo full-bleed behind everything, with solid reading cards on top.
     - Fill the space with useful content.
     - Merge the room name and the people stack into one calm header.
6. **Flat hierarchy and over-labelling.**
   - The panel captions ("What was agreed, and why" and so on) explain the interface.
     - The owner earlier asked for clarity ("What are messages?") and now says no clutter.
     - **Decision for you:** keep a caption only where a newcomer would truly be lost, at most 4 words. Prefer clear titles instead.
   - Section labels (Options, Evidence, Concern) all have the same weight.
     - **Fix:** give the evidence a small inline tally, with the caret next to the text.
   - Status words in the Leads log look alike.
     - **Fix:** give status a small dot or weight system, so "Rethink proposed" stands out from settled items.
7. **Fake-data seams.**
   - Every sample message shows "08:40": use realistic, varied times.
   - The hollow circles beside "Unclaimed" read as checkboxes: replace them with a "Claim" text button.
   - "as Maya · Claude" in the composer is ambiguous: make it clear that Maya is posting, for example "You (Maya)".
   - The people stack at the top right should show that each person brings their AI, for example a small AI mark on hover or in the popover.

## 4. Rules that still hold

- **People:** no presence, read receipts, "online", "idle" or "working" states for people (plan §3 rule 3).
- **Agents and colour:** every AI is equal, and there is one attention colour (red), used only for "needs you" and for a missed promise.
- **Restraint:** remove before adding; no glows, gradients or stray accents.
- **Type size:** body text at least 15 px, metadata at least 13 px at 1440.
- **Motion:** honour reduced motion.
- **Trace:** no trace of the previous product name anywhere.
- **Fonts:** Google Fonts only. No Inter, Roboto, Arial, Playfair or system stacks.

## 5. How to work

1. **Branch.** Work in `design/directions/glass-room/` only. Use a branch or worktree created from local `main`. If you are an agent in a worktree, run `git merge --ff-only main` first, because worktrees start at `origin/main`.
2. **Never push.** A push to `main` deploys production. The owner or the orchestrator merges.
3. **Never stage or commit** `.claude/settings.local.json`, any `.env*`, `docs/frontend-design-skill/` or `docs/rooms-proposal.html`.
4. **Use skills.** The skills repository is at `~/projects/skills-repository`. Run the skill-finder: `python3 ~/projects/skills-repository/skill-finder/scripts/find_skills.py "<task>" --json`. Round 7 used:
   - `interface-concept-designer` (navigation model, states);
   - `make-interfaces-feel-better` (subtraction, one row pattern);
   - `animation-graph-designer` (motion curves).

   For the elevator or hall picker, also consider `generative-media-designer` (plates) and `motion-choreographer` (the ride or walk).
5. **Test with real clicks in Chrome** at 1440, 1024, 800 and 390:
   - the switcher;
   - "Needs you", act and undo;
   - claim and task detail;
   - posting;
   - the new room picker and the walk;
   - Leads.

   Check the console and horizontal overflow. Update `window.__draft` hooks for any new state, for example `picker(open)`.
6. **Judge with the `design-critic` subagent** on fresh screenshots. Pass only the screenshot paths and a one-line product description. Never pass code, notes, earlier critiques or a target score. Fix and repeat. The owner prefers concrete outcomes over long polish loops, so stop when the score stops moving, and report.
7. **Log and commit.**
   - Add a short "Round 8" result to `design/decision-log.md`: the choices made and the critic score.
   - Update the draft's `README.md`.
   - Commit as `design: Glass room round 8`.
   - End commit messages with your co-author line if your tool adds one.

## 6. Checkpoints and handing back

The orchestrator (Claude Opus, in the owner's main session) will pick this work up again later, possibly on another machine. Work so that a cold reader can continue from git alone.

**Where to work**
- Work on the branch `design/round-8`.
- At every checkpoint, commit it and push only that branch: `git push origin design/round-8`.
- Never push `main`, and never merge into it.

**At every checkpoint** (after each critic pass, before a long break, or when the owner says "checkpoint"), update one file: `design/round-8-status.md`. Write it in plain language with these sections:
1. **Where it stands:** one paragraph.
2. **Checklist:** every item in section 3 and section 7, each marked Done, Partly or Not started, with one line of evidence for each (what you saw or tested).
3. **Decisions made:** each choice you made where the handoff gave you room, with the reason. For example: elevator lobby or hall, first-row band or floating card, the real liquid-glass kit or the CSS approximation, and the words chosen for promises.
4. **Owner feedback received:** his words quoted exactly, with the date, and what you did with each point. Also append them to `design/decision-log.md`.
5. **Critic scores:** one line per pass (date and score), plus the top three open gaps from the latest pass.
6. **Not verified:** browsers, devices, reduced motion, accessibility, and anything else.
7. **Next steps:** an ordered list, each step small enough to start cold.
8. **How to run:** the exact preview command and URLs, and any new build step (for example, a React island).
9. **Commits:** the list of hashes and titles since the branch started.

**Screenshots:** the `shots/` folders are gitignored. Copy the 6–10 most useful current screenshots to `design/review/round-8/`, which is committed. Keep the total under 3 MB (compress to JPEG if needed) and replace older ones instead of piling them up.

**Before each push**, check that nothing secret or local is staged: no `.env*`, no `.claude/settings.local.json`, no `CLAUDE.md`, nothing from `docs/frontend-design-skill/` or `docs/rooms-proposal.html`.

**Leave the tree clean:** no uncommitted changes and no stray scratch files in the repo. If something is half-done, commit it behind a clear note in the status file rather than leaving it uncommitted.

## 7. Done when

- Every owner point and critic gap above is fixed, or reported with a reason.
- A newcomer can tell in five seconds what needs them and what to press.
- No reading text sits over a visible photo edge, in any room.
- The room picker is the 3D ring: it feels like a place, shows all rooms, steps with a spring, and has a list fallback for 12+ rooms, keyboard and screen readers.
- Decisions use the slim name row (3 or fewer) or the stepped arc (4 or more).
- Controls, the switcher and overlays feel like liquid glass, with small, interruptible squash and stretch. The report says whether the real kit or a CSS approximation was used.
- The screenshots, the critic's score and a short list of what you did not verify are reported to the owner.
