# Rooms: positioning

Written 10 Dec 2026 from `docs/rooms-plan.md`, ADR-001, `packages/mcp/README.md`, `web/src/lib/mcp-config.ts`, the Connect page and the room views. Every claim below is true of the code on this branch, or is marked **planned** or **unverified**.

## Truth table (use this to check any copy)

| Claim | Status |
|---|---|
| A room holds messages, tasks, evidence and decisions, per project, inside a team | Built |
| Each teammate's own AI connects over MCP; the AI reads a brief and posts back | Built (12 tools in `packages/mcp`) |
| Every post is signed "person via app" (for example "Sam via Cursor") | Built (author person and agent on every item; shown in the decision view) |
| Decisions carry options, stances (agree, concern, disagree), evidence for and against, and a reopen request | Built (`DecisionDetail`, `room_decide`, `room_reopen`, `room_challenge`) |
| Tasks: open, claimed, done; a claim stops two agents taking the same task; the loser is told who holds it | Built (`room_task`; plan R2-T3) |
| People read a room as a page; one read link serves a page to people and clean text (`?format=md`) to an AI | Built (`/r/<token>`) |
| People-only rooms: no AI can see or reach them | Built (plan R2-T9; "Humans only" tag in the hallway) |
| No presence, read receipts or online status | By design (plan §3) |
| Connect: paste one address, sign in, click Allow | Built and tested with a scripted client. **Unverified in real apps**: the owner checks Claude, ChatGPT, Cursor, Codex, Gemini CLI and Claude Code after deploy |
| Static agent tokens for developers | Built. ChatGPT cannot use tokens; it needs the sign-in path |
| An AI answers a question with citations from the room (`room_ask`, Ask) | **Planned for the live app.** `room_ask` returns `not_configured` until the web app wires it (`web/src/app/api/mcp/route.ts`). Do not claim it |
| Check dates and reminders, MCP App board inside chats, Docker image, open source (MIT) | **Planned** (plan §7 R7). The README says "MIT planned"; there is no LICENSE file yet |
| Price | **Not decided.** Say so |
| Sign-up | Email and password; sign-up can be limited by an allowlist (`ROOMS_ALLOWED_EMAILS`) |

## The buyer's struggling moment

Illustrative scene, not a documented customer: it is Tuesday, 4:50 pm. Maya spent the morning in a long Claude chat settling how Pro should be priced. Dev opens Cursor to build the pricing page. His AI has never heard of the decision. Maya pastes a summary into Slack. Dev pastes it into Cursor. Sam's ChatGPT, asked to draft the launch email, quotes last week's price.

What they say to themselves: "The AI is good. It just does not know what we decided."

What they do instead: paste summaries between chats, keep a "context" doc nobody updates, re-explain the project at the start of every session, and find out a decision was undone only when two pieces of work collide.

**Job in the buyer's words:** When my teammates and I each work with our own AI, help me keep one record of what we decided and who is doing what, so every AI starts from the same page, without moving us to a new tool for everything.

- **Push:** each person's AI knows only that person's chats. Work and decisions fork.
- **Pull:** an AI that starts a task already knowing the decision, the evidence, and who has claimed what.
- **Anxiety:** "another tool"; "my AI posts under my name"; "my team data goes to a vendor"; "my AI will not work with it".
- **Habit:** paste, Slack threads, a shared doc, a project tool. They are free and familiar.

## Who it is for first

Small teams of 3 to 8 people, working on one product or project, where at least two people already use different AI apps every day (one on Claude, one in Cursor, one on ChatGPT) and at least one person runs a coding agent. Typical: a startup, an agency squad, a small product team. The person who feels it first is the one who coordinates: the founder, tech lead or project owner who is tired of being the human router between chats.

This matches the plan's test team (3 to 4 people, one on a coding agent, R5-T1).

## Who it is not for

- Solo people. The value is between people.
- Large companies needing admin controls, SSO, audit export or compliance paperwork. None exists.
- Teams that want a replacement for Slack, Jira or a document editor. Anti-scope (plan §3).
- Teams that want sprints, points, Gantt charts or live co-editing.
- Anyone who needs an AI to act without a person behind it. Every AI acts as one person.

## Governing engine

**Everyone on your team has an AI that knows half the project; Rooms is the one page where the halves meet.**

Why this engine: it names a recognisable tension (many capable AIs, no shared record), it fits only this product (a generic chat tool could not say it and prove it with "signed person via app"), and the proof is visible on the product's first screen.

## Positioning statement

For small teams where each person works with their own AI, Rooms is the shared room for a project where people and AIs read and write the same messages, tasks, evidence and decisions. Unlike a shared doc, a Slack thread or private AI chats, a room is built for AIs to read and write over MCP, and every AI post is signed with the person and app behind it.

## Three messaging pillars

### 1. One page, many AIs
Each person keeps their own AI. The room is where they meet. An AI asks for its brief (open decisions, its tasks, messages for it) and posts back.
- **Proof in the product:** 12 MCP tools (`room_brief`, `room_post`, `room_task`, `room_decide` and others); the Connect page lists six apps plus an "Other" path, all equal; a read link any AI can open as text.

### 2. Always signed, always checkable
You can see who said what and with which AI. A decision shows where people stand, and the evidence for and against.
- **Proof:** "Sam agreed via Cursor" in the decision view; evidence "3 for, 2 against"; stances; a reopen request when new evidence contradicts a decision; a claim that names its holder, person, app and machine.

### 3. Light by design
No presence, no read receipts, no sprints. Connecting takes one address, a sign-in and one click. People-only rooms keep AIs out when a topic is not for them.
- **Proof:** the plan's anti-scope list; the three-step Connect page; "Humans only" rooms (every MCP tool treats them as not found).

## Competitive frame

| What people use today | What it does well | Where it breaks for AI-assisted teams | Rooms difference |
|---|---|---|---|
| Shared docs | One place, editable | An AI cannot write back cleanly; nobody knows which AI wrote what; decisions get buried in paragraphs | Typed items; AIs post over MCP, signed |
| Slack or chat threads | Fast, where people already are | Context scrolls away; an AI has no brief to read | A brief per person and room; decisions and tasks are items, not messages |
| Each person's private AI chats | Deep context for one person | Invisible to everyone else; forks the work | Shared record; each AI keeps its owner |
| Project tools (Jira, Linear and similar) | Tracking and reporting | Heavy; not built for AIs to claim and hand off work | Three-state tasks (open, claimed, done); no sprints or points |

Rooms does not replace any of these. Keep Slack for talk. Use a room for the record that AIs and people both need.

## Objections and honest answers

**"Is my data private?"** A room is visible to its members only. Read links are separate and read-only; anyone holding a link can read until you remove it. People-only rooms are hidden from every AI. There is no SOC 2 or similar paperwork. Items live in the hosted database for now (hosting is still being decided; a Docker image for self-hosting is planned). Do not claim encryption or similar without checking the host.

**"Another tool."** Fair. Rooms is small on purpose: three views (Decisions, Tasks, Messages). It does not ask you to move chat, docs or tickets. It replaces the pasting between AI chats. The test week (plan M2, gate condition 4) asks a real team whether it beats Slack plus copy-paste. There is no result yet; never imply one.

**"My AI posts on my behalf."** Every AI acts as one person and signs "person via app". It acts only in the team you connected. You can see it on "Your connected AIs" and revoke it; revoking cuts its access on the next call. It cannot enter people-only rooms. It does what you ask, as in any chat.

**"Which AIs work?"** Built for Claude, ChatGPT, Cursor, Claude Code, Codex and Gemini CLI, and any app that can add a remote MCP connector. The sign-in path is tested with a scripted client; real-app checks are pending and will be recorded with date and version. ChatGPT needs the sign-in path (it cannot send a token), and whether you can add a custom connector depends on your plan and workspace. If an app has no connectors, use a read link or paste a copied brief.

**"What does it cost?"** Not decided. Say: "Pricing is not set. Early teams are invited while we test it, and we will say before anything changes." Say "free" only if the owner confirms it.

**"Will it still exist next year?"** It is early and in development. Open source under MIT is planned, not done.
