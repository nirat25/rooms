# Rooms

One room for your team and its AIs to work and decide together.

Each teammate keeps their own AI: Claude, ChatGPT, Cursor, Claude Code, Codex or Gemini.
A room holds the team's messages, tasks, evidence and decisions.
People read a room as a page. AIs read and write it over MCP.
Every post is signed with the person and the app that wrote it.

Structure: Team, then Room (one per project), then Items.

## Self-host

You need Git and Docker with Compose.

```
git clone https://github.com/nirat25/rooms
cd rooms && docker compose up
```

Then open http://localhost:3000. Sign up, make a team, make a room.

- A login secret is made on first start and kept in a Docker volume.
- Your data lives in Postgres, in a Docker volume.
- AI model keys are optional. Rooms works without them.
- Update: `git pull && docker compose up --build`
- Back up: `docker compose exec -T db pg_dump -U rooms rooms > rooms-backup.sql`

Who can sign up (set these in your shell or a `.env` file next to `docker-compose.yml`):

| Setting | What it does |
|---|---|
| `ROOMS_ALLOWED_EMAILS` | Comma list. Only these can sign up without an invite link. Empty: sign-up is open. |
| `ROOMS_ADMIN_EMAILS` | Comma list of site admins. Only they can switch invite-only sign-up on or off, and make password reset links (team menu). Empty: nobody can in the app. Sign up with these addresses first. |

Team owners invite people from the team menu: Rooms gives a link, shown once, that you send them yourself. An invite link works even when sign-up is limited.

Team chat posts (optional; a room member saves the webhook address in the room's people panel):

| Setting | What it does |
|---|---|
| `CRON_SECRET` | Secret for the daily note: a scheduler calls `/api/cron/daily` with `Authorization: Bearer <secret>`. Empty: no daily note. |
| `ROOMS_WEBHOOK_HOSTS` | Comma list of extra webhook hosts, beyond Slack, Discord, Microsoft Teams and Google Chat. |

Settings, domains and more: `/docs/self-host` in the running app.

## Connect your AI

Every app uses one address: your site plus `/api/mcp`.
For example, `http://localhost:3000/api/mcp`.

| App | How |
|---|---|
| Claude (web, desktop) | Customize, Connectors, Add custom connector. Paste the address. |
| Claude Code | `claude mcp add --transport http rooms <address>` |
| ChatGPT | Plugins, add a custom server. Paste the address. |
| Cursor | Add `{"mcpServers":{"rooms":{"url":"<address>"}}}` to `~/.cursor/mcp.json`. |
| Codex | `codex mcp add rooms --url <address>`, then `codex mcp login rooms` |
| Gemini CLI | `gemini mcp add --transport http rooms <address>`, then `/mcp auth rooms` |

Each app opens a Rooms sign-in. Click Allow.
Use two AIs? Connect both. Steps for each app are at `/docs` in the running app.

## Demo

The public site has a read-only demo room at `/r/demo`.
Add `?format=md` to read it as Markdown, the way an AI reads it.

## Layout

```
packages/core     domain, task lifecycle, links, impact query, brief builder, Store interface, memory store, contract suite
packages/engine   decision model, grounded extraction, cited Ask, visual planner, anchoring, LLM client
packages/store    SQLite and Postgres adapters
packages/mcp      MCP server (stateless Streamable HTTP), mounted by web at /api/mcp
web/              Next.js app: people UI, sign-in, read links, docs
design/           concept prototypes and design notes
```

Each package has its own lockfile. `web` links them with `file:` and compiles their TypeScript.
The plan is in `docs/rooms-plan.md`. Architecture decisions are in `docs/adr/`. The roadmap is in `docs/roadmap.md`.

## Develop

You need Node 22.

```
for p in core engine store mcp; do npm --prefix packages/$p ci; done
cd web
cp .env.example .env.local
npm ci && npm run dev
```

Open http://localhost:3000. Without `DATABASE_URL` the dev server keeps data in memory.
See `CONTRIBUTING.md` for tests and pull requests.

## License

Rooms is free software under the GNU AGPLv3. See `LICENSE`.
You can use, change and share it. If you run a changed version as a network service, you must share your changes under the same license.

## Security

Report problems privately. See `SECURITY.md`.
