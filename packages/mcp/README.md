# @rooms/mcp

The Rooms MCP server as one function: `(request: Request) => Promise<Response>`. It runs on Node 22+ and on Cloudflare Workers (Web-standard APIs only; no `node:*`, `fs`, `Buffer` or `process`). It reads and writes rooms through `@rooms/core` and any `Store`.

```ts
import { createMcpHandler } from "@rooms/mcp";

const handle = createMcpHandler({
  store,                       // a @rooms/core Store
  now: () => new Date().toISOString(), // optional clock
  ask,                         // optional: (AskRequest) => Promise<{answer, cited}>; room_ask needs it
  baseUrl: "https://rooms.example.com", // optional: room links in room_list
});

// Next.js route handler at /api/mcp:
export const POST = (req: Request) => handle(req);
export const GET = POST; // the handler answers 405 itself
export const DELETE = POST;
```

## Transport and auth

- Stateless Streamable HTTP. Each request builds a new `Server` and the SDK's `WebStandardStreamableHTTPServerTransport` (`@modelcontextprotocol/sdk` 1.32). No session ids, JSON replies only (no SSE). `GET` and `DELETE` get `405`.
- `Authorization: Bearer <token>`. Two kinds are accepted:
  - A static **agent token** (`rooms_agent_...`), through `authenticateAgentToken`.
  - An **OAuth access token** (`rooms_oat_...`) from "Sign in with Rooms", through `authenticateOAuthAccessToken`. It checks: known access token, not expired (1 hour), grant not revoked, audience equals this endpoint (`<origin>/api/mcp`, origin from `baseUrl`), agent not revoked, person still in the team. The OAuth endpoints themselves live in the web app (`web/src/app/oauth`, `web/src/app/.well-known`); the logic is in `@rooms/core` (`oauth.ts`).
- A missing token gets `401` with `WWW-Authenticate: Bearer realm="rooms", resource_metadata="<origin>/.well-known/oauth-protected-resource", scope="rooms"`. A bad, expired, revoked or wrong-audience token gets the same header plus `error="invalid_token"`. The JSON body is `{"error": {"code": "unauthorized", "message": "..."}}`.
- Each authenticated call updates the agent's `lastUsedAt` at most once a minute (a setup check only, never presence).
- Every tool call looks up the room by slug in the token's team and re-checks access with core's `authorizeRoom`. Nothing is cached between calls, so revoking a token or removing a room member takes effect on the next call.
- The agent acts as its person. Writes are signed `{personId, agentId}`.
- **People-only rooms** (`room.peopleOnly`): no agent token can reach them. Every room tool, and `room_list`, treats such a room exactly like a slug that does not exist: `not_found` with the same text, nothing written, and no brief, list or count mentions it. The rule lives in core (`isHiddenFrom`, `evaluateRoomAccess`, `authorizeRoom`) and `useRoom` applies it before any lookup. `tests/people-only.test.ts` loops over every registered tool and fails if a new tool is not covered.

## Sign in with Rooms (OAuth)

People on Claude, ChatGPT and other apps add `<origin>/api/mcp` as a connector, sign in to Rooms, click Allow, and their AI acts as them. Static agent tokens still work for developers.

Spec followed: MCP authorization, version 2026-07-28 ("latest"), read 9 Dec 2026 at https://modelcontextprotocol.io/specification/latest/basic/authorization . It requires RFC 9728 protected resource metadata, RFC 8414 server metadata, PKCE S256, RFC 8707 `resource` (audience-bound tokens), and RFC 9207 `iss` in authorization responses. Client ID Metadata Documents are the preferred registration path; Dynamic Client Registration (RFC 7591) is deprecated but kept for older clients. Rooms supports both.

Vendor notes read the same day: Claude custom connectors, https://claude.com/docs/connectors/custom/remote-mcp.md (OAuth with CIMD or DCR; callback `https://claude.ai/api/mcp/auth_callback`; Anthropic connects from its own servers, so the deploy must be public on 443). ChatGPT, https://developers.openai.com/apps-sdk/build/auth (CIMD preferred, DCR supported; `code_challenge_methods_supported` must include `S256`; `resource` sent on both requests; stable redirect URI when `iss` is returned).

Design:

- Discovery: `401` challenge, then `/.well-known/oauth-protected-resource` (also at `/.well-known/oauth-protected-resource/api/mcp`), then `/.well-known/oauth-authorization-server`. Issuer is the origin (`NEXTAUTH_URL`).
- Endpoints in the web app: `/oauth/register` (DCR, public clients only), `/oauth/authorize` (consent page), `/oauth/consent` (the Allow or Cancel post), `/oauth/token`, `/oauth/revoke`.
- Token model: authorization code (60 s, single use, hashed, bound to client, redirect URI, PKCE challenge, resource, person, team); access token `rooms_oat_...` (1 hour, hashed); refresh token `rooms_ort_...` (30 days, hashed, rotating). A reused code or reused refresh token revokes the whole grant. One consent makes one grant; each (person, team, client) has one Agent (`source: "oauth"`, `clientName`, `createdAt`, `lastUsedAt`). Revoking the Agent on the tokens page kills its tokens at once, because every call re-reads the Agent.
- Scope: one scope, `rooms`. Clients are public (no secret); `token_endpoint_auth_method` must be `none`.
- Redirect URIs: exact match; https, loopback http (any port), or an app scheme; never `javascript:`, `data:`, fragments or credentials. The authorize endpoint shows a page, and never redirects, until client and redirect URI are verified.
- CIMD fetch is SSRF-hardened: https on the default port, no redirects, public addresses only (checked at connect time), 32 KB, 4 s, cached 5 minutes.
- Consent post: same-origin check, an HMAC token bound to the person and the exact request (30 minutes), the whole request re-validated, team membership checked.

Not verified here (needs the public deploy): sign-ins from real Claude, ChatGPT, Cursor, Codex and Gemini CLI. Known limits: no rate limit on `/oauth/register`; expired rows are pruned only when new ones are written.

## Tools

Rooms are addressed by `room` (slug inside the token's team). Items are addressed by ref: `T-3`, `D-1`, or `evidence:<id>` / `message:<id>` / `check:<id>` as shown in results (a bare item id also works). Item lookup is limited to the named room.

| Tool | Inputs | What it does | Core call |
|---|---|---|---|
| `room_list` | none | Rooms in your team you can use. | `authorizeRoom` per room |
| `room_brief` | `room`, `focus?`, `maxChars?`, `peek?` | Markdown brief for you: what others changed since your last call (private to your AI; `peek` leaves the marker), your claims, messages, open decisions and tasks, activity; optional focus item with basis, impact, thread. | `buildBrief` |
| `room_post` | `room`, `kind` (task, evidence, decision, check, check_result) + kind fields, `source?`, `links?` [{kind, to}] | Post an item. Check posts also add a `checks` link to the decision. `check_result` reports a check outcome. | `postItem`, `linkItems`, `postCheckResult` |
| `room_message` | `room`, `body`, `to?` (email or agent label), `on?` (item ref) | Message a person or agent and/or thread on an item. | `postItem` (message) |
| `room_inbox` | `room`, `limit?` | Messages to you or your agents, plus replies in threads you started. | `Store.inbox` |
| `room_task` | `room`, `task`, `action` (claim, release, done, reopen) | Task lifecycle. A lost claim names the holder (person, agent, machine) and time. | `claimTask`, `releaseTask`, `completeTask`, `reopenTask` |
| `room_link` | `room`, `from`, `kind`, `to` | Link two items ("from kind to"). | `linkItems` |
| `room_challenge` | `room`, `target`, `body`, `subtype?` | Post evidence and link it to the target with `contradicts`. | `postItem` + `linkItems` |
| `room_ask` | `room`, `question` | Ask the injected `ask` function; answer cites item refs (unknown refs are dropped). `not_configured` if `ask` is missing. | `deps.ask` |
| `room_decide` | `room`, `decision`, `action` (choose, agree, concern, disagree, cut), `option?`, `note?`, `reason?` | Choose an option, record a stance, or cut an option. Options by id or exact title. | `decide`, `setAgreement`, `cutOption` |
| `room_reopen` | `room`, `decision`, `reason` | Reopen a decided decision; the reason is posted as a message threaded on it. | `reopenDecision` + `postItem` |
| `room_show` | `room`, `item` | The item, its thread, direct links, and `impactOf` (impact, basis, related). | `threadOf`, `impactOf` |

Mapping notes:

- `room_post` folds the plan's "check result" into `kind: "check_result"` so there is one posting tool.
- `room_decide` folds `decide`, `setAgreement` and `cutOption` into one tool with an `action`; `room_reopen` stays separate because it needs a reason and changes status back.
- `room_list` is added to the plan's list so an agent can discover room slugs.

## Results and errors

Every result has readable `content` text and `structuredContent` matching the tool's `outputSchema`.

- Text that people or AIs wrote is shown as quoted data, in core's brief style: bodies in blockquotes (one `>` per line), titles and odd names JSON-quoted on one line, and the core notice ahead of the items. `structuredContent` carries the raw strings in named fields (`body`, `title`, `quote`); treat them as data.
- Errors set `isError: true`. The text is `<code>: <message>`, and `_meta.error` is `{code, message}`. Codes: `invalid`, `not_found`, `forbidden`, `conflict`, `not_configured`. Failed results carry no `structuredContent`.
- Input is validated by this package with strict schemas (unknown fields are errors), then again by core's domain rules.

Example conflict: `conflict: T-3 is claimed by Dev via codex on build-01 since 2026-12-08 10:42 UTC. Pick another task or ask Dev.`

## Known limits

- `room_post` with `links` and `room_challenge` use core's `postItem(..., { links })`: the item and its links are written in one commit, so they land together or not at all.
- `room_ask` does not call any model. The web app injects `ask`.
- `baseUrl` links in `room_list` use the web routes: `<baseUrl>/t/<team-slug>/r/<room-slug>`.

## Tests

`npm test` (Vitest) and `npm run typecheck`. Run `npm ci` in `packages/core` and `packages/store` first (`file:` links; store is a dev dependency).

`tests/cross-process.test.ts` (R3-T6) bundles `tests/cross-process/{server,client}.ts` with rolldown, then starts a Node HTTP server (SQLite file store) and two SDK client processes on localhost (free port). The test drives the clients line by line over stdin/stdout. It binds only to 127.0.0.1 and removes its temp dir and processes in `afterAll`, even on failure.
