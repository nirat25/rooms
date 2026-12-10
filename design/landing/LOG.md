# Landing page: decision log

Started 10 Dec 2026. Skill: flagship-site-director. Update every round.

## Buyer and value

- **Buyer:** a small team (3–8 people) where people use different AIs every day (Claude, ChatGPT, Cursor, a coding agent). The person who feels it first coordinates: founder, tech lead or project owner, tired of being the human router between chats. Source: `docs/marketing/positioning.md`.
- **Job in their words:** "When my teammates and I each work with our own AI, help me keep one record of what we decided and who is doing what, so every AI starts from the same page."
- **Value moments (one stop each):**
  1. No more pasting: every AI reads the same room.
  2. Every post is signed "person via app", so you know who and which AI.
  3. Decisions hold: options, evidence for and against, where people stand, and a reopen request when new evidence appears.
  4. Tasks can't be taken twice: a claim stops two AIs doing the same work.
  5. People-only rooms: some rooms no AI can see.
- **Primary action (round 3):** Self-host (one command / GitHub). **Secondary:** Open the demo room. Quiet: Sign in, Star on GitHub, Cloud waitlist. (Rounds 1–2 used Request access.)
- **Engine:** "Everyone on your team has an AI that knows half the project; Rooms is the one page where the halves meet."
- **Copy source:** `docs/marketing/copy.md` (recommended tagline "Stop pasting context between your team's AIs."). Truth table in `positioning.md` decides what may be claimed.

## Decided (owner, 10 Dec 2026)

- "The homepage, the signup/sign-in page, is looking very bland. It's just rooms. What does it mean? We need to have a rooms icon. We need to have some cool visualisation there. That landing page needs to be thought through perfectly."
- Use flagship-site-director; present one or two directions; the owner approves one.
- Main action: **Request access**. Page: **scroll story**, and sign-in / sign-up get the same look. World: **one direction in the rooms world, one deliberately different**. Media: **Codex image generation allowed** (owner's ChatGPT subscription).
- Help videos: keep them all for now. The per-app connect videos repeat each other and can be consolidated later. The owner finds some not smooth enough.

### Round 3 direction (owner, 10 Dec 2026)

- **Lean on A, fused with B.** "I know this scroll and step-by-step in option A is standard design, but I like that uniqueness or creativity of option B. Somehow, can we fuse those two and see how we can really drive home the point? It's more about messaging, simplifying, and telling what it is."
- **Names:** no "Dev" ("Dave is sounding like Dev"). Persona renamed to Theo (Theo Okonkwo in the seed).
- **Headline must say what it is:** a common place where you and your team work together with your team's AIs.
- **Must say:** whatever is in a room is readable and understandable by machines as well as humans.
- **Must say:** use the AI subscriptions you already have; together they get shared context, common understanding, and a traceable decision log.
- **Open source.** "At this point, this will mostly be an open-source project." The site should look like an open-source project's site. No pricing: "free forever", within bounds; the owner will not pay for others' hosting. Keep a path to monetise later without barriers to trying now.
- **License: AGPLv3** (owner choice). Self-hosting is free; a hosted Cloud or commercial license can come later.
- **Try path: self-host + live demo room** (owner choice). Main action: run it yourself (one command). Second: open a live read-only demo room (a person sees a page; an AI gets clean text from the same link). "Rooms Cloud, later" email list keeps the paid path open.

### Round 7 notes (owner, 10 Dec 2026)

- Headline option 1 stays: "One room for your team and its AIs / to work and decide together."
- Show the hard question first, then the competing inputs pop in.
- Scroll too jumpy: stops must settle; the decision must assemble fully.
- Autoplay everywhere; remove user actions inside self-playing stops.
- AIs are team members with their own character: made-up monogram tiles (no vendor logos: trademark risk).
- Arrival: "Everyone and their AIs. One room." Decision log feel: For green, Against red, Decided ink. (Owner decision; red otherwise means "needs you".)

### Round 8 notes (owner, 10 Dec 2026)

- Critic round 7: 6/10. Owner chose: keep tinted AI tiles, trim other row markers; show the five facts fully once (hero), later stops move the room forward.
- Hero headline changed: "Stop pasting between your team's AIs. / One room where everyone works and decides."
- Shared-context line 2 becomes "Nobody briefs an AI twice."

## Must survive

- From A: the photographic birch-and-beige building, doors as beats, the arrival where the far wall becomes the room page, the specific Pro launch copy, the live claim demo.
- From B: lanes (each person with their own AI) visibly feeding one shared room; the disagreement (3 seats vs 5) resolving into one decision; the decision card layout (options, stances, for/against, reopen).

## Rejected

- The current landing (wordmark, one line, two buttons): "bland and prosaic".

## Budgets

- First picture: ≤ 500 KB. Full scroll: ≤ 6 MB desktop, ≤ 3 MB phone. Round 1 is a moving draft, not final render.

## Ownership

- `design/landing/a/` builder A; `design/landing/b/` builder B. Each direction is self-contained in round 1. `web/` is owned by the view-redesign builder until it merges.

## Open

- Before launch these must exist, or the site must not claim them: a public repository, a LICENSE file (AGPLv3), a one-command self-host path (Docker Compose), self-host docs, a seeded public demo room with a read link. The plan lists Docker and the license as planned (R7).
- The Cloud waitlist has no backend yet. Owner decides where emails go.
- No customer numbers, quotes or logos exist. None may be invented. Pricing not decided.

### Building (owner, 10 Dec 2026)

- Owner: fix the phone polish and the placeholders, then build. The US-or-EU example is still hard to follow as one decision thread; owner accepts it for now to move on. Revisit the example after launch.
