# Hosting Rooms on Cloudflare Workers

`web/` runs on Workers through OpenNext (`@opennextjs/cloudflare` 1.20.1). Vercel still works unchanged. Nothing is deployed yet.

**Plan answer: use Workers Paid, $5/month.** Free allows 10 ms CPU per request. Server-rendered pages plus scrypt sign-in are very likely above that (estimate: the local preview does not enforce CPU limits).

| Limit | Free | Paid ($5/month minimum) | Rooms |
| --- | --- | --- | --- |
| CPU per request | 10 ms | 30 s default, up to 5 min | too much for Free |
| Requests | 100,000/day | 10M/month, then $0.30/M | fine |
| CPU included | n/a | 30M ms/month, then $0.02/M | fine |
| Worker size (uncompressed) | 64 MiB | 64 MiB | 8.4 MiB (1.9 MiB gzip) |
| Static files | 20,000, 25 MiB each | 100,000, 25 MiB each | 106 files, 23 MB |
| Hyperdrive queries | 100,000/day | no daily cap | one page uses several |
| Subrequests per request | 50 | 10,000 | |

Static asset requests are free. No total asset size limit is listed.

## Verified, read 2026-12-24
- Adapter supports all Next 16 releases within its peer range: https://opennext.js.org/cloudflare
- `pg` 8.16.3+ runs with `nodejs_compat` (installed 8.23.1): https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-drivers-and-libraries/node-postgres/
- `node:crypto` is fully supported: https://developers.cloudflare.com/workers/runtime-apis/nodejs/
- Limits: https://developers.cloudflare.com/workers/platform/limits/
- Prices: https://developers.cloudflare.com/workers/platform/pricing/
- Hyperdrive on Free: https://developers.cloudflare.com/hyperdrive/platform/pricing/
- Local proof: `--webpack` build, sign-up and sign-in (scrypt), signed-in pages, MCP, OAuth metadata, both database paths.

## Owner steps (in `web/`)
1. Create a Cloudflare account and choose Workers Paid.
2. `npm ci`, then `npx wrangler login`.
3. `npx wrangler hyperdrive create rooms --connection-string="<existing Postgres URL>" --caching-disabled`. Put the printed id in the `hyperdrive` line of `wrangler.jsonc`. Caching must stay off, or people see stale rooms.
4. `npm run cf:build && npx opennextjs-cloudflare deploy`.
5. `npx wrangler secret put <NAME>` for: `NEXTAUTH_SECRET`, `NEXTAUTH_URL` (the exact address you open), `ROOMS_ALLOWED_EMAILS`, `ROOMS_ADMIN_EMAILS`, `LLM_PROVIDER`, `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` (and `OPENAI_BASE_URL` if used). `ROOMS_PUBLIC_SITE` only if you want the public site.
6. Test on the `workers.dev` address: sign in, open a room, connect one AI.
7. Add the custom domain to the Worker, then set `NEXTAUTH_URL` to it.
8. Rollback: point the domain's DNS back to Vercel. The database is shared, so no data moves. Keep the Vercel project.

Local preview: put `DATABASE_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL` in `web/.dev.vars` (ignored by git), then `npm run cf:build && npm run cf:preview`.

## Known gaps
- **OAuth by client metadata URL fails on Workers.** `web/src/server/oauth-cimd.ts` passes `lookup` to `node:https`, which Workers does not support. The server still advertises it, so some AI apps may fail to connect. Fix before moving the domain. Agent tokens and client registration work.
- Use Hyperdrive. Without it each request opens up to 3 database connections; 60 simultaneous page loads exhausted a 100-connection Postgres.
- Next.js 16.2.9 has critical `npm audit` advisories (also on Vercel today). Upgrade to 16.5.2+, then the adapter.
- SQLite and the memory store do not run on Workers.
- The demo seed (`web/src/server/demo.ts`) shares one promise across requests; a cancelled first request could stall it (public site only).
- The daily chat note has no scheduler on Workers: the `crons` entry in `web/vercel.json` is Vercel only.
  Any scheduler works if it calls `GET /api/cron/daily` with `Authorization: Bearer <CRON_SECRET>`.
  A Cloudflare Cron Trigger needs a custom worker entry, which this repo does not have.
  Posts on a decided or reopened decision need no scheduler.
