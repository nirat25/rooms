# Rooms launch post pack

Nothing here is posted. The owner posts everything. Open `index.html` to see every post next to its asset, with a Copy button.

The facts in these files come from the Wave 9 truth table (open source AGPLv3, self-host with docker compose, demo room, MCP, signed posts, one claim at a time, people-only rooms, Cloud "later" with a waitlist, no prices). Older drafts in `docs/marketing/` (`social.md`, `copy.md`) predate the open-source decision. This pack replaces them for launch.

## What is in the pack

| File | What it holds |
|---|---|
| `index.html` | One preview page: each post, its asset, a Copy button. Relative paths only. |
| `linkedin.md` | 3 posts: launch, the problem scene, open source and self-host. Hook, body, call to action, asset, first comment. |
| `x.md` | A 6-post thread and 3 single posts, each under 280 characters, with an asset per post. |
| `reddit.md` | 3 posts for 3 communities (r/selfhosted, r/mcp, r/cursor), with a rule-check note for each. |
| `show-hn.md` | Show HN title and the maker's first comment. |
| `product-hunt.md` | Name, tagline (34 of 60), description (196 of 260), maker comment, gallery order. |
| `assets/` | Images, carousel PDF, two films and a poster (about 17 MB in all). |

Assets, at real sizes:

- `rooms-link-1200x627.png`: LinkedIn and link-card image.
- `rooms-portrait-1080x1350.png`: LinkedIn portrait.
- `rooms-x-1600x900.png`: X image.
- `rooms-square-1080x1080.png`: square.
- `rooms-carousel-1080x1350.pdf`: 6-slide LinkedIn document (`carousel-1..6.png` are small previews for `index.html`).
- `rooms-promo-16x9.mp4` (1920x1080, 33 s) and `rooms-promo-1x1.mp4` (1080x1080, 33 s): silent, burned-in captions, H.264, no audio track. `rooms-promo-poster.jpg` is the poster frame.

All pictures and the film use real captures of the live site (https://rooms.niratpatel.com), taken 11 Dec 2026. No UI is drawn by hand. If the site changes before launch, rebuild the assets.

## Which skill made what

- `hook-craft`: the hooks, thread openers, titles and taglines. Starting moment: a person pasting a summary from one AI chat into another, because a teammate's AI never saw the decision. Routes tried before choosing: (1) the pasting scene ("Every person on my team has their own AI. Each AI knows half the project."), (2) a disagreement scene (Claude says US, Cursor says EU), (3) a control angle ("Your AIs stay yours", for the open-source post). Each of the three LinkedIn posts uses a different route. The Show HN title uses a plain-description route because HN punishes cleverness.
- `articulation-craft`: the post bodies. One sentence per line, one scene, concrete names from the demo room, no hype words.
- `clarity-first`: the plain-language check. Short words, active voice, defined terms (MCP is explained as "how each AI reads and writes the room"), the same words for the same things (room, post, decision, task).
- `generative-media-designer`: it asks for real product screens as the core and generated material only where it adds atmosphere. The landing's own photography already supplies the atmosphere, so no images were generated. The Codex image budget (max 8) was not used. All photographs seen in the assets are the site's own plates.
- `video-shotcraft`: the film workflow (inspect product evidence, storyboard feature by feature, real screens as material, review of rendered frames). It is built from a frame-by-frame capture of the live landing page (1920x1080), a push-in on each stop and a caption band below. It does not use the Remotion template from that skill.

## Quality gate: design-critic scores

I ran the `design-critic` subagent on the 1200x627 image, the first carousel slide and one film frame, without telling it a target. Two rounds.

| Asset | Round 1 | Round 2 |
|---|---|---|
| Link image 1200x627 | 6 | 6 |
| Carousel slide 1 | 5 | 6 |
| Film frame (decision) | 6 | 5 |

None reached 9. After round 2, I made a few last fixes (crop moved off the nav sliver, a shorter film caption) and did not re-score them. The critic's remaining gaps: the site photography is soft when enlarged (screens captured at 1x for the film, 2x for the stills); the film's cropped website chrome (nav fragments and a scroll marker) still shows at the edges; and the layouts use a text-left, picture-right split. Fixing those needs new captures or a new design, not copy changes. The owner may accept them for launch or ask for a new round.

## Order to post

1. Day 0, morning: Show HN (weekday, US Eastern morning). Stay online 2 hours. Only if the checklist below is done.
2. Day 0, same day: LinkedIn post 1 (launch) and the X thread. Pin the thread.
3. Day 1: Product Hunt launch (the owner picks the day; PH resets at midnight Pacific).
4. Day 2: Reddit r/selfhosted. Day 4: r/mcp. Day 6: r/cursor. One community every 2 to 3 days.
5. Day 3: LinkedIn post 2 (problem scene, carousel). Day 7: LinkedIn post 3 (open source). Single X posts on days 2, 4 and 6.

## Pre-post checklist (the owner)

- [ ] Connect each AI app with real accounts (Claude, ChatGPT, Cursor, Claude Code, Codex, Gemini CLI). Until then the posts say "works over MCP" and "setup steps for", never "tested with". After you check an app, you may say so for that app only.
- [ ] Confirm "my team" is true in LinkedIn posts 1 and 3, the Show HN comment, the Product Hunt comment and Reddit r/cursor ("Small team, three AI apps ... what we do now"). If not, change it to the true version.
- [ ] LinkedIn post 1 and the Show HN comment use Maya, Theo and Sam as an example scene. They are the demo room's people, not real colleagues. Add "for example" before the names if you want it explicit.
- [ ] Run the self-host path on a clean machine: `git clone https://github.com/nirat25/rooms`, then `cd rooms && docker compose up`. The posts promise this.
- [ ] Open `https://rooms.niratpatel.com/r/demo` signed out, and with `?format=md`. Both must load.
- [ ] The GitHub repo is public and has the LICENSE file (AGPLv3), a README and issues turned on.
- [ ] The waitlist on the site has a place to send the emails (the older notes say it had no backend). The posts mention the waitlist.
- [ ] Read each community's rules page (r/selfhosted, r/mcp, r/cursor), and the Show HN guidelines. Message moderators if self-promotion is unclear. Skip a community that bans it.
- [ ] Check the Product Hunt form fields and image sizes on the day. The pack's limits (tagline 60, description 260) are the ones from the brief.
- [ ] Watch the films once with sound off, on a phone.
- [ ] Do not post before you can answer comments for 2 hours.

## Links to use

- Site: https://rooms.niratpatel.com
- Demo room (read-only, no sign-in): https://rooms.niratpatel.com/r/demo  (add `?format=md` for the AI view)
- Source: https://github.com/nirat25/rooms
- Connect address of the live site: https://rooms.niratpatel.com/api/mcp

## Things I did not invent

No numbers of users, stars, customers, quotes or logos. No prices. No "tested with". AI apps appear only as text or as the site's own tinted tiles. Demo people are Maya, Theo, Sam, Lee and Priya.
