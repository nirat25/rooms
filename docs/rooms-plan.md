# Rooms — project plan

**Status:** approved by the owner on 8 Dec 2026; build started the same day. This document is the source of truth for the Rooms build.
**Architecture:** `docs/adr/001-rooms-architecture.md`.
**Human-readable proposal:** the private "Rooms Proposal" artifact (https://claude.ai/artifact/KHZWnKu1mG2s7CWDXvwpVp).

## 1. What Rooms is

Each teammate keeps their own AI (Claude, ChatGPT, Cursor, Claude Code, Codex, Gemini) on their own machine. A **room** gives the whole team, and every AI, one record of messages, tasks, evidence and decisions. People read it as a page; agents read and write it over MCP.

- **Repository:** the current GitHub repository (the owner renames it later). **Product name:** Rooms.
- **Structure:** Team → Room (one per project; the unit you share) → Items.
- **Items:** message, task, evidence (quote, claim, assumption, risk, question), decision, check. Each item is signed with the person and the AI that wrote it.
- **Links:** typed links between items (§4.3), a deliberate slice of a knowledge graph.

## 2. Decision log

| Date | Decision |
|---|---|
| 8 Dec 2026 | Rooms fully replaces the previous product in the same repository. No trace of the previous product stays in code, docs or UI. Git history is not rewritten. The repository name and the domain change later, by the owner. |
| 8 Dec 2026 | Product name Rooms. The unit is a room; "decision" names the key item inside it. |
| 8 Dec 2026 | Structure Team → Room → Items. A new room only when different people need it or the work is unrelated. |
| 8 Dec 2026 | Light tasks: open → claimed → done. A claim stops two agents doing the same task. No sprints, points or estimates. |
| 8 Dec 2026 | Check dates, not background watches. Each reopen condition gets a date and an owner. |
| 8 Dec 2026 | The test covers the read link, MCP tools, authorship, messages and tasks, with a four-part gate. |
| 8 Dec 2026 | Knowledge graph: keep a slice (typed links), not a full knowledge graph, because entity extraction, cross-room permissions and graph views add complications. |
| 8 Dec 2026 | Rooms deploys from `main` to the current production site; the owner renames the domain later. Deploy only at large chunks (§6). |
| 8 Dec 2026 | Hosting beyond the current setup is decided in a separate conversation (Cloudflare is a candidate). Build stays portable (ADR-001). |
| 8 Dec 2026 | The human UI must be polished, using the skills repository: the liquid glass kit, the Inspora effects and the motion skills (R4). |
| 8 Dec 2026 | Build by orchestration: the orchestrator (Opus) plans, reviews, merges and deploys; Sonnet 5.5 subagents build in isolated worktrees (§10). |
| 9 Dec 2026 | Owner request: people-only rooms, where no AI has access (for example a Leads room), and a decision log across the rooms a person belongs to. Tasks R2-T9 and R2-T10. |
| 9 Dec 2026 | Owner direction for the room UI (round 8): the room picker is a 3D ring of glass room cards (shot-library `carousel-3d`); decisions use a stepped arc only when a room has 4 or more; interactions use the liquid-glass kit with springy squash and stretch. Reading surfaces stay solid. |

## 3. Product rules

**Tenets:**
1. Serve the reader: the person reading the room, and the agent reading the brief.
2. Structure over decoration. Glass and motion must make hierarchy or cause and effect clearer, or they are cut.
3. No surveillance: no read receipts, no presence tracking, no activity scores for people.
4. Every AI is equal: no vendor gets features the others cannot use.
5. Opinionated by design: the product makes layout choices; teams do not configure them.

**Anti-scope** (do not build):
- A replacement for Slack, Jira or document editors. Rooms stays light.
- Sprints, story points, estimates, Gantt charts.
- Live co-editing of the same item.
- Read receipts, "seen by", online indicators for people.
- Arbitrary code in rooms.
- A full knowledge graph: automatic entity extraction, cross-room graph queries, graph views.

## 4. Architecture

See ADR-001 for the decisions. Summary:

### 4.1 Layout

```
packages/core     domain, task lifecycle, links, impact query, brief builder, Store interface, memory store, contract tests
packages/engine   decision model, grounded extraction, cited Ask, visual planner, anchoring, LLM client
packages/store    SQLite (node:sqlite) and Postgres (pg) adapters
packages/mcp      MCP server and tool handlers
web/              Next.js app: people UI, auth, read links, /api/mcp
design/           concept prototypes and design system notes
```

### 4.2 Portability rules

- One SQL schema for SQLite (and so Cloudflare D1) and Postgres; one contract suite for every adapter.
- `core` and `mcp` use only Web-standard APIs.
- Keep the deployed env names: `DATABASE_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `LLM_PROVIDER`, provider API keys.

### 4.3 The knowledge-graph slice: typed links

People and agents link items with `supports`, `contradicts`, `implements`, `derived_from`, `about`, `blocks`, `checks`, `supersedes`. Links are explicit, deterministic and testable. They power two features:
- **Impact list:** when a decision reopens, list everything linked to it (tasks, drafts, dependent decisions).
- **Focused briefs:** an agent working on a task gets the linked decision, evidence and quotes, not the whole room.

Links show as lists and panels, never as a graph drawing.

## 5. The reset (R1)

The reset removes the previous product and moves the reusable engine into the new layout.

**Why it is more than deleting files:** deleting takes minutes. The work is moving the kept engine code into `packages/engine`, renaming it, making every kept test pass in the new layout, stripping the web app to a clean shell that still builds, and repairing CI, which has been red since July (lint errors) and has never run the test suite. It runs in parallel with the core model and the design concepts, so it adds little to the calendar.

**Keep → `packages/engine`:** `app/src/semantic/`, `app/src/agent/`, `app/src/visual/`, `app/src/collab/{comments,stateMachine,review}.ts`, `app/src/persistence/{access,identity}.ts`, `app/src/convert/client.ts`, with their tests and the `app/tests/fixtures/semantic/` fixtures (renamed to neutral names).

**Keep in `web/`:** Next.js setup, Tailwind, ESLint and Playwright config; `web/src/server/auth/password.ts`; the decision view components in `web/src/components/visual/` (moved to `web/src/components/decision-views/`, rewired to `@rooms/engine`).

**Remove everything else:** all spikes, agent scratch folders, root scratch scripts and old briefs, old requirement and phase documents, the document conversion and editing engine, the old review surface and its CSS, the old persistence layer, migrations and operations scripts, seeds, and every remaining mention of the previous product name.

## 6. Milestones and deploy chunks

| Milestone | What | Owner | Estimate |
|---|---|---|---|
| M0 Approve | Proposal approved | Owner | Done, 8 Dec 2026 |
| M1 Build | R1 Reset, R2 Core, R3 MCP, R4 Room UI | Orchestrator and agents | about 2 weeks of build sessions |
| M2 Use | A real week of the test team's work in one room (R5) | Owner and team | 1 week |
| M3 Gate | Four conditions; continue, route B or stop (R6) | Owner | 1 day |
| M4 Grow | Only if the gate passes (R7) | Orchestrator and agents | planned after the gate |

**Deploy chunks** (a push to `main` deploys production):
- **Deploy 1:** R1–R3 done plus a clean, minimal room page: people can sign in, create a team and a room, connect an AI over MCP, and see items arrive.
- **Deploy 2:** R4 done: the polished room UI. This completes M1.
Before each deploy: clean-clone build, full test suite, and a local smoke run of the main flows.

**M1 exit checklist (hard stop before M2):**
1. Every R1–R4 task meets its "done when".
2. CI is green and runs unit, contract and end-to-end tests.
3. Two agents on two different machines hand off a task through a room in a real run.
4. Every client in R3-T5 connects, recorded with date and version.
5. The owner walks through the room UI; the design-critic subagent scores it 9/10 on fresh screenshots.
6. Hosting for the test week is settled (H-1).

## 7. Tasks

Types: `[AGENT]` built by a subagent and reviewed by the orchestrator. `[HUMAN]` owner judgment or people; agents may scaffold but **never fabricate results**. `[HYBRID]` agent builds, owner decides or supplies input.

### R1 Reset

| ID | Type | Task | Done when |
|---|---|---|---|
| R1-T1 | HUMAN | Deploy policy. | Settled 8 Dec: deploy from `main` at chunks only. |
| R1-T2 | AGENT | Remove the previous product (§5 "Remove"). | Listed material is gone; `git grep -i` for the previous product names finds nothing outside lockfiles. |
| R1-T3 | AGENT | New `README.md` (public, open-source ready). The orchestrator rewrites local `CLAUDE.md`. | A fresh session can start from `CLAUDE.md` and this plan alone. |
| R1-T4 | AGENT | ADR-001. | Done 8 Dec (`docs/adr/001-rooms-architecture.md`). |
| R1-T5 | AGENT | Move kept code into `packages/engine` and strip `web/` to a clean shell that builds. | Engine tests pass in the package; `web` builds from a clean clone; no import points at removed code. |
| R1-T6 | AGENT | Repair CI: lint, unit, contract and Playwright tests all run and pass. | CI workflow green on the branch. |
| R1-T7 | HYBRID | Drop legacy tables from the production database. Destructive: the orchestrator lists the tables and asks the owner first. | Owner confirmed; only the `rooms` schema remains in use. |

### R2 Core model

| ID | Type | Task | Done when |
|---|---|---|---|
| R2-T1 | AGENT | Domain types and validation: Team, Person, Agent (vendor, machine label, owner), Room, Item kinds, Link kinds. Every item carries author person, author agent, time and source. | Deterministic tests cover every kind and every invalid case. |
| R2-T2 | AGENT | Decision item on the engine: options, cut reasons, agreement, decided and reopened states. | Engine tests pass; a decision round-trips through the store. |
| R2-T3 | AGENT | Task lifecycle with an atomic claim, release, and visible stale claims. | Two concurrent claims give exactly one winner on every adapter. |
| R2-T4 | AGENT | Messages to a person or an agent, threaded on any item; inbox query. No read state. | Tests cover direct, threaded and inbox queries. |
| R2-T5 | AGENT | Append-only room event log; the timeline reads from it. | Every write produces one event; history replays to current state. |
| R2-T6 | AGENT | Store interface, memory store and contract suite in `core`; SQLite and Postgres adapters in `packages/store`. | The contract suite passes on all three. |
| R2-T7 | AGENT | Permissions: team and room membership, read-link tokens, agent tokens. | Tests prove no cross-room or cross-team reads, including through links. |
| R2-T8 | AGENT | Impact query over typed links, with a depth limit. | On the Pricing example it returns the pricing page task, the launch email and the dependent decision. |
| R2-T9 | AGENT | People-only rooms: a room flag. Agent tokens cannot list, read or write such a room; it has no read link; server-side AI features (Ask, extraction) are off in it. | Tests prove every MCP tool and link returns "not found" for an agent token, and no brief mentions the room. |
| R2-T10 | AGENT | Decision log query: decisions across the rooms a person belongs to, with status, who decided and the next check. | Tests prove it never includes rooms the person is not a member of, and excludes people-only rooms for agent tokens. |

### R3 MCP and agents

| ID | Type | Task | Done when |
|---|---|---|---|
| R3-T1 | AGENT | MCP server with tools `room_brief`, `room_post`, `room_message`, `room_inbox`, `room_task`, `room_link`, `room_challenge`, `room_ask`, `room_decide`, `room_reopen`, `room_show`. | Schema tests for every tool; errors are typed and readable by agents. |
| R3-T2 | AGENT | Agent brief per person and room: open decisions, my tasks, messages for me, recent timeline, linked context, size budget. Items framed as data with authors. | Deterministic tests, including a prompt-injection item that stays inert. |
| R3-T3 | AGENT | Cited Ask over room items (engine `agent/ask`). | Eval test with golden set, rubric, LLM judge and threshold. |
| R3-T4 | AGENT | Read link: one URL serves a page to people and clean text to an AI. | Tests for HTML, Markdown and revoked tokens. |
| R3-T5 | HYBRID | Connection guides for Claude, ChatGPT, Claude Code, Codex, Cursor and Gemini CLI. Owner connects with own accounts. | Each client recorded as working, with date and version. |
| R3-T6 | AGENT | Cross-process test: two scripted MCP clients claim, message and hand off a task. | Passes in CI. |
| R3-T7 | AGENT | Web sign-in, team and room creation, agent-token management, minimal room page (Deploy 1). | Playwright covers sign-up → team → room → token → item appears. |
| R3-T8 | AGENT | "Sign in with Rooms": OAuth for the MCP endpoint (protected resource and authorization server metadata, client registration, PKCE, consent page, rotating tokens), so people add Rooms to Claude, ChatGPT and other apps by pasting one address and clicking Allow. Static agent tokens stay for developers. The Connect page leads with this path and offers a room link and a copyable brief for apps without connectors. | Security tests pass; a scripted client completes discovery, sign-in, consent, token exchange, a signed post, refresh and revocation end to end. Real-app sign-ins are checked by the owner after deploy. |

### R4 Room UI (design track)

Skills come from `~/projects/skills-repository`. The orchestrator judges each design round with the `design-critic` subagent on fresh screenshots until it scores 9/10, without telling it the threshold.

| ID | Type | Task | Skills | Done when |
|---|---|---|---|---|
| R4-T1 | HYBRID | Three real concept directions for the room, with outside variety (seed strings, named inspiration). Owner picks one. | interface-concept-designer | Owner chooses a direction. |
| R4-T2 | AGENT | Design system: type, per-person colours, glyph grammar (circle item, bar decision, square check result), light and dark, motion tokens. Liquid glass from the pinned liquid-glass-ui kit (GlassTabs, GlassButton, popover, dialog, toast, input) with spring squash-and-stretch tokens, only on navigation, view tabs, buttons, the composer and overlays; never under long reading text; solid fallback; springs frozen under reduced motion. | animation-graph-designer (liquid-glass-ui, Inspora), interface-correctness | Tokens documented; glass components work with fallback and pass contrast checks. |
| R4-T3 | AGENT | Room shell: team and room navigation as a 3D ring of room cards (step-rotating, front room lit, press to walk in; a list fallback past 12 rooms and for keyboard and screen readers); one panel at a time with a bottom view switcher (Decisions, Tasks, Messages). Room identity: a line icon from a built-in icon library, picked automatically from the room name and changeable by people; a room photo from a set of 12 plates per floor (no repeats on a floor, reused on other floors), also changeable. | interface-correctness | Keyboard and screen-reader paths work. |
| R4-T4 | AGENT | Timeline: filters, author colours, typed glyphs, motion for arriving items. | animation-graph-designer, motion-choreographer | Respects reduced motion; smooth on a mid-range laptop. |
| R4-T5 | AGENT | Decision page: options, evidence, agreement, Ask, impact list. | make-interfaces-feel-better | Matches the chosen concept. |
| R4-T6 | AGENT | Board: open, claimed, done; agent and machine on each card; claim and hand-off motion. | animation-graph-designer | A claim race shows one clear winner. |
| R4-T7 | AGENT | Inbox: messages and threads, no read tracking. | interface-correctness | No read state stored or shown. |
| R4-T8 | AGENT | "Connect your AI" flow with a short embedded explainer. | interface-motion-explainer | A new person connects without help. |
| R4-T9 | AGENT | Polish and audit: accessibility, mobile, dark mode, reduced motion, glass over worst-case backgrounds. | make-interfaces-feel-better, interface-correctness | Design-critic 9/10; audit findings fixed. |
| R4-T10 | AGENT | Generated images or video, only if the concept needs them. Keys in gitignored `.env.agents` with a spend cap. | generative-media-designer | Assets ship without keys. |

### R5 Use week

| ID | Type | Task |
|---|---|---|
| R5-T1 | HUMAN | Choose 3–4 people (at least one runs a coding agent), one real project and the week. |
| R5-T2 | HYBRID | Agent prepares onboarding notes; owner runs onboarding. |
| R5-T3 | HYBRID | Agent scaffolds an observation log that counts posts per day by kind from the timeline (no read tracking); owner adds notes. |
| R5-T4 | HUMAN | The team runs three decisions plus daily tasks and messages through the room. |

### R6 Gate

| ID | Type | Task |
|---|---|---|
| R6-T1 | HYBRID | Agent compiles evidence for conditions 1–3 from the timeline. Owner rates condition 4 and decides: continue, route B or stop. Never report results before the team runs the week. |

Gate conditions: (1) two or more teammates connect their own AI in 2 of 3 decisions; (2) an AI cites a teammate's item without being asked; (3) tasks or messages go through the room on 4 of 5 workdays; (4) the team rates it above Slack plus copy-paste.

### R7 Grow (outline; detailed after the gate)

MCP App board inside AI chats · check dates and reminders · paste door · Agent Plugin · hosting move (after H-1) · domain rename.

Pulled forward by the owner on 10 Dec 2026 (wave 8): open-source v0.1 under **AGPLv3** (owner decision; replaces the earlier MIT plan) with README, CONTRIBUTING, SECURITY and a roadmap; Docker Compose self-host; the public product site at `/` behind `ROOMS_PUBLIC_SITE=1`, with a read-only demo room at `/r/demo` and a Rooms Cloud waitlist; the repository rename to `rooms` (needs the owner's yes). No pricing: free to self-host.

### Promotion track

Positioning, copy, channel plan and the ordered owner/agent checklist are in `docs/marketing/` (start with `docs/marketing/promotion-todo.md`). It does not change the gate.

### Side track

| ID | Type | Task | Needed by |
|---|---|---|---|
| H-1 | HUMAN | Hosting for the test week and beyond (separate conversation; Cloudflare is a candidate). The current production setup works as a default. | Before M2 |

## 8. Testing model

1. **Deterministic tests** for all non-AI behaviour: domain rules, claims, permissions, links, impact query, event log, store contracts, MCP schemas. Run in CI on every push.
2. **Eval tests** for all LLM output (grounded extraction, cited Ask): golden set, rubric, LLM judge, thresholds. Every real failure joins the golden set. Never exact-string asserts.
3. **Manual checks** for what no harness can judge (client connection, design quality, the test week). Mark them as manual.

## 9. Working rules

- Phase gates are hard stops. A failed gate goes back to the owner.
- `[HUMAN]` results are never fabricated.
- Agents never push. The orchestrator pushes `main` only at deploy chunks (§6).
- Secrets never enter git: `.env*`, `.env.agents`, `.claude/settings.local.json`.
- Destructive production actions (dropping tables, deleting data) need the owner's explicit yes at the time.
- Next.js shared state: module-level caches can be re-created by the dev server and bundler layers. Share state through `globalThis` only when a cached failure cannot poison other routes.
- Run Playwright with one worker unless the store is isolated per worker.

## 10. How the build runs

- The orchestrator splits work into waves of independent tasks. Each subagent (Sonnet 5.5) works in its own git worktree and branch, owns a fixed set of folders, runs its tests, commits on its branch and reports.
- The orchestrator reviews each branch (diff, tests, rules in this plan), merges it into local `main`, and runs the full suite after each merge.
- **Wave 1:** R1 reset (whole repo except `packages/core` and `design/`) · R2 core model in `packages/core` · R4-T1 design concepts in `design/`.
- **Wave 2:** store adapters (`packages/store`) · MCP server (`packages/mcp`) · web sign-in, teams, rooms and tokens (`web/`).
- **Wave 3:** read link, cross-process test, minimal room page → **Deploy 1**.
- **Wave 4:** R4 UI tasks on the chosen concept → design-critic loop → **Deploy 2**.
