# Contributing to Rooms

Thanks for helping. This file covers setup, tests and pull requests.

## Setup

You need Node 22 and Git. Docker is optional.

```
git clone https://github.com/nirat25/rooms
cd rooms
for p in core engine store mcp; do npm --prefix packages/$p ci; done
cd web
cp .env.example .env.local
npm ci
npm run dev
```

Open http://localhost:3000. Without `DATABASE_URL`, the dev server keeps data in memory and loses it on restart.
For a real database, set `DATABASE_URL` (Postgres) or `ROOMS_SQLITE_PATH` (a SQLite file) in `web/.env.local`.

Layout:

- `packages/core`: domain rules, Store interface, memory store, contract suite. Web APIs only.
- `packages/engine`: decision model, extraction, cited Ask, LLM client.
- `packages/store`: SQLite (`node:sqlite`) and Postgres (`pg`) adapters.
- `packages/mcp`: MCP server. Web APIs only.
- `web/`: the Next.js app.

There are no npm workspaces. Each package has its own lockfile. `web` links the packages with `file:`.

## Tests

Package tests (install `core` first):

```
npm --prefix packages/core ci && npm --prefix packages/core test
npm --prefix packages/<name> ci && npm --prefix packages/<name> test
```

Web:

```
cd web
npm run lint
npm run build
npm run test:unit
npm run test:e2e
```

- Run end-to-end tests with one worker. The suite shares one store, so two workers give false failures.
- If Playwright cannot find Chromium, run `npx playwright install chromium`, or set `CHROMIUM_EXECUTABLE_PATH` to a Chrome you have.
- Postgres tests need a throwaway database. Set `ROOMS_TEST_DATABASE_URL` to a local test cluster. Never point tests at a real database.

How we test:

- Write deterministic tests for everything that is not AI output.
- Test AI output with evals: a golden set, a rubric, a judge and a threshold. Do not assert exact strings.
- Mark checks that only a person can do as manual.

## Pull requests

- Keep each pull request to one change. Small is better.
- Add or update tests. Run lint, build and the tests above before you push.
- Explain what changed and why. Show a screenshot for UI changes.
- Never commit secrets: no `.env*` files, keys or tokens.
- Follow `docs/rooms-plan.md` §3 for product rules and what Rooms will not do (no presence, no read receipts).
- Interface text is plain: short lines, one sentence each, literal words.
- By contributing, you agree that your work is licensed under AGPLv3, the license of this project.

## Report a security problem

Do not open a public issue. See `SECURITY.md`.
