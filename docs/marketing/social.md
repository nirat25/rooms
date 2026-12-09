# Rooms: channel plan and launch calendar

Draft of 10 Dec 2026. Copy rules and claims: `copy.md` and the truth table in `positioning.md`. The owner posts everything. `{site}` is the product address. No post goes out before the gate in `promotion-todo.md` ("Launch readiness") is met. Drafts use illustrative scenes, never invented customers, numbers or quotes.

Core hook for all channels (engine: everyone on the team has an AI that knows half the project): the pasting between AI chats.

## Channel plan

| Channel | Audience | Format | Cadence |
|---|---|---|---|
| LinkedIn | Founders, tech leads and project leads at small teams | Text post with a screenshot; one short video | 2 posts a week in launch weeks; then 1 |
| X | AI builders, indie developers | Short thread with GIF; single posts | 4 a week in launch weeks |
| Reddit | Communities of people using Claude, Cursor, MCP | One text post per community with a demo GIF; reply to every comment | One community every 2 to 3 days; never the same text twice |
| Hacker News | Developers | One Show HN, only when a person can try it | Once |
| Product Hunt | Early adopters, makers | One launch | Once |
| YouTube | People searching "connect X to Y" | One 2-minute demo; one Short per app connection | Demo on launch day; Shorts spread over 2 weeks |
| Instagram and TikTok reels | Founders, makers | The same vertical cuts as Shorts, captions on screen | Same days as Shorts |
| Newsletters | AI-tools and indie-maker readers | One short pitch email to editors; or a sponsored slot if the owner chooses | 3 pitches in week 2 |
| Community Slack and Discord (AI builders, MCP, indie makers) | Builders | One post in the right channel, after reading the rules and, where needed, asking a moderator | Week 2 |

### LinkedIn
- **Voice:** first person, plain, one scene, one screenshot.
- **Draft 1 (scene):**
  Maya decided Pro pricing in a Claude chat on Tuesday morning. By 4:50 pm, Dev's AI was building the pricing page from last week's price.
  This is a made-up example. Every team that mixes AI apps has a version of it.
  The AIs were fine. They had never seen the decision. So the people pasted summaries between chats.
  I built Rooms for this. One shared page per project. Everyone's own AI reads it and posts to it. Every post is signed: "Sam via Cursor".
  It is early. Pricing is not set. Want to try it with your team for a week?
- **Draft 2 (what it does not do):**
  What Rooms does not have: online dots, read receipts, sprints, story points.
  What it has: one page per project for your team and each person's own AI. Decisions with evidence for and against. Tasks that one AI can claim at a time. Rooms for people only.
  Small on purpose. {site}
- **Draft 3 (the video):** Short caption for the 2-minute demo: "How a team connects three different AIs to one room. No code in the demo. One address, one sign-in, one click." Link in the first comment.

### X
- **Draft 1 (single):** Your AI is good. It just was not there when you decided. Rooms: one shared page per project for your team and everyone's own AI. Early. {site}
- **Draft 2 (thread):**
  1/ Each person on my team has their own AI. Each AI knows half the project.
  2/ So we paste summaries between Claude, Cursor and ChatGPT. We are the glue.
  3/ Rooms is one page per project. Messages, tasks, evidence, decisions. People read it in a browser. AIs read and write over MCP.
  4/ Every post is signed "person via app". Two AIs cannot take the same task. A decision shows the evidence for and against.
  5/ No read receipts. No online dots. Rooms for people only.
  6/ Early. Pricing not set. Connecting is one address, a sign-in and a click. {site}
- **Draft 3 (GIF post):** Two AIs reach for one task. One gets it. The other is told who has it. (GIF: the task-claim help video.) Rooms.

### Reddit
Rules not read: the Reddit rules pages could not be fetched on 10 Dec 2026 (the fetch tool is blocked on reddit.com) and a web search did not return the rule text. **Before each post, the owner reads the community's sidebar and rules page, and messages the moderators if self-promotion is unclear.** Suggested communities, with what is known and unknown:

| Community | Why | Known, 10 Dec 2026 | Do this |
|---|---|---|---|
| r/ClaudeAI | Claude users who build things | A search found Anthropic's contest page that mentions a "Built with Claude" flair for project posts (Aug to Sept 2025, so possibly changed). Rules text not read | Read rules; use a project flair if one exists; disclose you built it |
| r/mcp | MCP builders | Directory sites describe it as a place to share MCP projects. Rules not read | Read rules; lead with the MCP design (OAuth, brief, claim) |
| r/cursor | Cursor users | Not checked | Read rules; show the Cursor connection |
| r/ChatGPTCoding | Developers using AI coding tools | Not checked | Read rules; show the Codex or ChatGPT connection |
| r/SideProject | Makers sharing projects | Not checked | Read rules; show-and-tell format |

General norms to follow: say you built it in the first line; do not post the same text in many places; answer every comment; give before you ask; no upvote requests; no sock puppets. A widely cited guide suggests that promotion should be about 10 percent of your activity (a third-party guideline, not a rule).

- **Draft 1 (r/mcp):**
  Title: I built a shared "room" that each teammate's own AI reads and writes over MCP (OAuth, atomic task claims)
  Body: I built this, so take it as show-and-tell. Each person on my team uses a different AI app, so context stayed in private chats. Rooms is one shared record per project. AIs get a brief (`room_brief`), post items, and claim tasks atomically. Room content is shown to the model as quoted data. Auth is OAuth with PKCE, with static tokens for developers. I have tested it with a scripted client and am still checking real apps. What would you want from the tool list? {site}
- **Draft 2 (r/ClaudeAI):**
  Title: I built a place where my team's Claude, Cursor and ChatGPT all see the same decisions
  Body: (I built this.) We were pasting summaries between chats. Rooms is one page per project. You add it to Claude as a custom connector with one address, sign in, click Allow. It is early and pricing is not set. I would like feedback on the connection steps. Screenshot of the decision view attached.
- **Draft 3 (r/SideProject):**
  Title: Rooms: one shared page for a team and everyone's own AI
  Body: Why I built it, what it does and does not do (no presence, no read receipts, no sprints), and what is not built yet (cited Q&A, check dates, open source). I would like to know who it is for, in your view.

### Hacker News
- **Audience:** developers; they dislike hype and sign-up walls.
- **Format:** one Show HN, text from `copy.md`. Post on a weekday morning, US Eastern; the owner stays online for 3 hours to answer.
- **Condition:** HN's Show HN page says projects should be ready to try, ideally without sign-up. Offer a public demo room (read link) or open sign-up first.
- **Drafts:** the title and text in `copy.md`. Second comment to post yourself: a short list of design choices (stateless MCP, atomic claims, people-only rooms, no presence) with the reasons.

### Product Hunt
- **Audience:** early adopters. **Format:** listing, gallery of 4 to 5 images and the demo video, maker first comment. **Cadence:** once, on a Tuesday to Thursday.
- **Draft:** `copy.md` has the tagline, description and first comment. Draft gallery captions: "1. The hallway: one room per project." "2. A decision with evidence for and against." "3. Tasks: one AI claims at a time." "4. Connect in three steps." "5. People-only rooms."
- Unverified: current Product Hunt field limits and timing rules; read https://help.producthunt.com launch guide on the day.

### YouTube
- **2-minute demo (script outline):** 0:00 the scene (three AIs, three chats, one pasted summary). 0:20 create a room. 0:35 connect an app (one address, sign in, Allow). 1:05 an AI posts a decision; show "via". 1:25 two AIs reach for a task; one wins. 1:45 a people-only room. 1:55 the address and "early, pricing not set". Captions on screen; the team's silent help videos supply footage.
- **Shorts:** one per app connection (under a minute, captions): "Connect Claude to Rooms", and so on for ChatGPT, Cursor, Claude Code, Codex, Gemini CLI. Title format: "Add Rooms to {app} in 40 seconds". Check the time claim against the finished clip before using it.
- **Draft description:** "Rooms is one shared page for a team and each person's own AI. This clip shows {app}. Steps are on the Connect page: {site}. Rooms is in development."

### Instagram and TikTok reels
- Same vertical cuts as Shorts, with the first frame readable without sound: a text card "Stop pasting context between your team's AIs." Silent video, big captions, 15 to 40 seconds.
- **Draft captions:** "Two AIs. One task. One winner." / "Where your AI looks up what you decided." Add a link in the bio.

### Newsletters
- **Audience:** readers of AI-tools and indie-maker newsletters. Choose 3 by reading what they recently ran; do not name any from memory in outreach.
- **Format:** a 5-line pitch to the editor.
- **Draft pitch:** "Hi {name}, I made Rooms, a shared page for a team and each person's own AI (Claude, ChatGPT, Cursor and others connect over MCP). It is early and free to try for now (confirm before sending). A 60-second clip: {link}. Happy to answer questions for your readers."
- Paid placements are an owner money decision (see `promotion-todo.md`).

### Community Slack and Discord
- **Audience:** AI builders and MCP groups. Pick 3 the owner already belongs to; do not join only to post.
- **Draft:** "I made a thing and want honest feedback, not clicks. It is a shared page per project for a team and each member's own AI. The part I am least sure about is the connection step. Would anyone try it for 10 minutes? {site}"

## Help videos: which cut goes where

The team is making short silent help videos, under a minute, with on-screen captions: one per app connection and one per room feature.

| Video | YouTube | Shorts | Reels and TikTok | X GIF | LinkedIn | Docs |
|---|---|---|---|---|---|---|
| Connect: Claude | Playlist | Yes | Yes (cut 20 s) | Loop of the Allow click | No | Connect page |
| Connect: ChatGPT | Playlist | Yes | Yes | No | No | Connect page |
| Connect: Cursor | Playlist | Yes | Yes | No | No | Connect page |
| Connect: Claude Code | Playlist | Yes | Yes | Terminal GIF | No | Connect page |
| Connect: Codex | Playlist | Yes | Yes | Terminal GIF | No | Connect page |
| Connect: Gemini CLI | Playlist | Yes | Yes | Terminal GIF | No | Connect page |
| Feature: the hallway (room ring) | In demo | Yes | Yes (strongest visual) | Yes | Yes | Landing |
| Feature: a decision with evidence | In demo | Yes | Yes | Yes | Yes (lead video) | Landing |
| Feature: reopen request | In demo | Yes | Yes | Yes | Yes | Landing |
| Feature: task claim | In demo | Yes | Yes | Yes (best GIF) | No | Landing |
| Feature: messages | In demo | Optional | No | No | No | Docs |
| Feature: people-only room | In demo | Yes | Yes | Yes | Yes | Landing |
| Feature: read link | In demo | Optional | No | No | No | Docs |

Rules for every cut: first frame readable without sound; no on-screen claim that is not in the truth table; each video shows the real product, not mock-ups; record real-app clips only after the owner's real-app check passes.

## Two-week launch calendar

Day 1 is the day the gate is met (see `promotion-todo.md`, "Launch readiness"). If the gate is not met, move the whole calendar; do not skip steps.

| Day | Step | Who |
|---|---|---|
| Before day 1 | Real-app checks pass, site is live, demo team and videos ready, analytics and feedback channel in place | Owner (see todo) |
| 1 (Tue) | Publish site. Post the launch announcement on LinkedIn and X. Email 5 to 10 friends who run small teams. Publish the 2-minute demo on YouTube | Owner posts; agent prepares |
| 2 | Show HN, morning US Eastern, if a person can try it. Owner answers comments for 3 hours | Owner |
| 3 | First Short (Claude connection). Reel and TikTok cut. Thank people who replied; log feedback | Owner |
| 4 | Reddit: r/mcp, after reading its rules | Owner |
| 5 | LinkedIn post 2 (what Rooms does not have). X thread | Owner |
| 6 to 7 | Rest. Fix the top 3 reported problems. Answer every reply | Agent and owner |
| 8 (Tue) | Product Hunt launch, 12:01 am Pacific (verify time rule). Maker comment ready. Ask known friends to try it and comment honestly; no upvote requests | Owner |
| 9 | Reddit: r/ClaudeAI and r/cursor, after rules. Short: ChatGPT connection | Owner |
| 10 | Newsletter pitches (3 editors). Community Slack and Discord post | Owner |
| 11 | Short: Cursor and Claude Code connections. X GIF of the task claim | Owner |
| 12 | LinkedIn post 3 (demo). Reddit: r/SideProject | Owner |
| 13 | Short: Codex and Gemini CLI connections. Review which posts brought sign-ups | Owner and agent |
| 14 | Review: counts of visits, sign-ups, connections and feedback themes. Write a short "what we learned" post. Decide what to repeat | Owner |

What to measure (no invented targets): visits to the site, requests for access, teams created, AIs connected (from the Connect page status), and the feedback replies by theme. Do not set or publish success numbers before the first results exist.
