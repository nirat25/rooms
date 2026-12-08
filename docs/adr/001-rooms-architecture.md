# ADR-001: Rooms architecture

**Status:** Accepted by the orchestrator on 8 Dec 2026 under the owner's instruction to start building. The owner may reverse any point.
**Context:** `docs/rooms-plan.md` §4. Hosting is undecided (Cloudflare is a candidate), so the build must stay portable. Production today deploys `web/` on Vercel from `main`, using the env names `DATABASE_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `LLM_PROVIDER` and the provider API keys.

## Decisions

1. **Layout.**
   ```
   packages/core     domain types, validation, task lifecycle, links, impact query, brief builder,
                     Store interface, in-memory store, store contract test suite (pure TS, Web APIs only)
   packages/engine   reused decision engine: decision model, grounded extraction, cited Ask,
                     visual planner, anchoring, LLM client (moved from the old app/ package)
   packages/store    SQLite adapter (node:sqlite) and Postgres adapter (pg); both pass the core contract suite
   packages/mcp      MCP server (Streamable HTTP, stateless) and tool handlers
   web/              Next.js 16 / React 19 app: people UI, auth, read links, /api/mcp route
   design/           concept prototypes and the design system notes
   ```
   `web/` keeps its path because the hosting project builds from it. It can move when hosting changes.

2. **Packages without npm workspaces.** Each package has its own `package.json` and lockfile. `web` depends on them through `file:` links (`"@rooms/core": "file:../packages/core"`) and compiles their TypeScript through Next's `transpilePackages`; packages ship source, not `dist/`. This keeps today's working deploy pattern. If a clean clone does not install a linked package's own dependencies, `web`'s `prebuild` installs them (`npm --prefix ../packages/<name> ci`), as the old setup did. A clean-clone build is the proof.

3. **Runtime portability.** `core` and `mcp` use only Web-standard APIs (no `fs`, no `node:*`), so they can run on Node or Cloudflare Workers. Node-specific code lives only in `packages/store` and `web` server code. Local development uses Node 22 or later.

4. **Store.** The `Store` interface lives in `core`. Adapters:
   - memory (in `core`, for tests and agents' local work),
   - SQLite through the built-in `node:sqlite` (local and self-hosted; SQL kept compatible with Cloudflare D1),
   - Postgres through `pg` (hosted now, `DATABASE_URL`). Rooms tables live in the Postgres schema `rooms`, so they never collide with legacy tables in `public`. Legacy tables are dropped only by plan task R1-T7, with explicit owner approval.
   Writes go through one transaction that appends to the `events` log and updates the current-state tables.

5. **Identity.** People sign in with Auth.js (NextAuth) email and password, keeping `NEXTAUTH_SECRET` and `NEXTAUTH_URL`. AIs use **agent tokens**: one per person, team and client, labelled with vendor and machine; stored hashed; revocable. Read links use separate read-only tokens per room.

6. **MCP.** `@modelcontextprotocol/sdk` server in stateless Streamable HTTP mode, mounted at `web` route `/api/mcp`, authenticated by bearer agent token. Tools are listed in plan task R3-T1.

7. **Read link.** `/r/<token>` serves semantic HTML that reads well as plain text when an AI fetches it; `?format=md` returns Markdown.

8. **IDs.** Sortable random string IDs for all records; per-room human numbers for tasks (`T-1`, `T-2`) and decisions (`D-1`).

9. **LLM.** The engine's provider client stays (`LLM_PROVIDER`, `ANTHROPIC_API_KEY` or the OpenAI-compatible variables). `MOCK_AI=1` gives deterministic stubs for tests.

10. **UI.** React 19 with Tailwind CSS 4 (already installed) so the liquid glass kit from `~/projects/skills-repository/animation-graph-designer/assets/liquid-glass-ui/` can be used as pinned. The design system is set in task R4-T2 after the owner picks a concept.

11. **Tests.** Vitest in every package; Playwright in `web` with one worker. CI runs lint, unit, store contract tests (SQLite always; Postgres through a CI service container) and Playwright, and must be green before any deploy.

12. **Deploys.** A push to `main` deploys production (the current production domain, until the owner renames it). Agents never push. The orchestrator merges agent branches locally and pushes `main` only at deploy chunks (plan §6), after a clean build and the full test suite pass locally.

## Consequences

- Parallel agents rarely conflict: each package has its own lockfile, and agents own separate folders.
- Some duplication of dev dependencies across packages; acceptable for now.
- Moving to Cloudflare later needs a Workers adapter for `web` (for example OpenNext) and a D1 or Hyperdrive store; `core` and `mcp` need no change.
