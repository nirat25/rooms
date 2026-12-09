# Glass room (round 8: room ring, decision arc, solid reading sheets, liquid-glass kit)

Open `index.html` (`?clean=1` hides the option switcher, `?noclaim` skips the auto claim). Sample data only (`../shared/room-content.js`, extended in `index.html` to 8 rooms and 5 decisions in EU billing). Plates come from `../glass-office/plates/`. Review JPEGs are in `../../review/round-8/`.

Thesis: Rooms helps a teammate see what a room needs from them and act on it in plain words, keeping reading text on solid ivory sheets framed inside calm architectural rooms while using liquid-glass refraction and spring physics on navigation and controls.

## What changed in round 8
- **Liquid-glass island (`lab/`):** built a Vite + React 19 + Tailwind 4 + `@ui-sdk/react@0.1.0-beta.13` bundle (`lab/bundle/glass-island.js` and `glass-island.css`) mounting the repository's `liquid-glass-ui` kit (`GlassTabs` for the bottom view switcher, `GlassLayer` for the primary/secondary decision buttons) with CSS/spring fallbacks for toast, popovers, FLIP task claims, and composer focus swell.
- **Plain words, zero "check":** all revisit conditions use one short pattern (`Rethink if churn passes 4% · now 4.6%`, `Revisit 5 Mar if EU buyers reject euro pricing`); open decisions read as questions; Leads log uses `Settled`, `Open question`, and `Rethink proposed` with dot + weight hierarchy.
- **Needs you:** placed as the first full-width band inside the solid Decisions sheet (never an overlapping floating layer). Acting compresses it into a one-line confirmation and triggers a centered Undo toast above the bottom dock.
- **Solid reading sheets:** Decisions, Tasks, Messages, Leads log, and Notes sit on solid `#f8f5ef` sheets so room edges and the Leads slatted ceiling never bleed behind reading text.
- **3D Room Ring Picker (Hallway):** clicking the top-left room button or pressing `G` opens the 8-room 3D ring over `corridor.jpg` with distinct plate crops, spring rotation (drag, scroll, arrows, side-card click), front-card `Enter →` pill, search filter, and an accessible `List view` toggle.
- **Decisions:** rooms with 3 or fewer decisions (`Pro launch`, `Onboarding`, `Hiring`) use a slim decision tab strip above the detail; rooms with 4 or more (`EU billing`, 5 decisions) use the Stepped 3D Decision Arc with compact title-only side previews and one pagination bar.
- **Leads:** labeled clearly at room level (`Acme / Leads · 🔒 Humans only`, plus `Off-limits for AI` in the header).
- **Tasks & Messages:** centered vertical balance, hairline lane dividers, `Open` + quiet `Claim` buttons, `Done` strikethroughs, tinted blocker callout, varied realistic message times, flush system-dot alignment, dimmed `Post` until text is entered, and `"Posting as You (Maya) · with Claude"`.
- **Phone (390 px):** full-bleed room plate behind solid cards, merged top bar with non-overlapping monogram discs, wrapped decision tabs, and clean single front-card focus in the hallway picker.

## Hooks
`window.__draft`: `view(name)`, `room(id)`, `walk(from, to, t)`, `claim(t)`, `swap(t, to)`, `picker(open, listMode)`, `arc(idx)`, `ringAt(x)`, `state`.
