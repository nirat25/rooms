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
- `Authorization: Bearer <agent token>`. The token goes through `authenticateAgentToken`. A missing, unknown or revoked token gets `401`, a `WWW-Authenticate: Bearer realm="rooms"` header and a JSON body `{"error": {"code": "unauthorized", "message": "..."}}`.
- Every tool call looks up the room by slug in the token's team and re-checks access with core's `authorizeRoom`. Nothing is cached between calls, so revoking a token or removing a room member takes effect on the next call.
- The agent acts as its person. Writes are signed `{personId, agentId}`.

## Tools

Rooms are addressed by `room` (slug inside the token's team). Items are addressed by ref: `T-3`, `D-1`, or `evidence:<id>` / `message:<id>` / `check:<id>` as shown in results (a bare item id also works). Item lookup is limited to the named room.

| Tool | Inputs | What it does | Core call |
|---|---|---|---|
| `room_list` | none | Rooms in your team you can use. | `authorizeRoom` per room |
| `room_brief` | `room`, `focus?`, `maxChars?` | Markdown brief for you: your claims, messages, open decisions and tasks, activity; optional focus item with basis, impact, thread. | `buildBrief` |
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

- `room_post` with `links` and `room_challenge` write the item and then each link, as separate events, because core's `postItem` cannot add links in its commit. Links are checked first. If a link write still fails, the result carries a `warnings` entry. See the proposed core change in the build report.
- `room_ask` does not call any model. The web app injects `ask`.
- `baseUrl` links in `room_list` use `<baseUrl>/rooms/<team-slug>/<room-slug>`; adjust when the web routes are fixed.

## Tests

`npm test` (Vitest, no network) and `npm run typecheck`. Install `packages/core` first (`npm ci`), because `@rooms/core` is `file:../core`.
