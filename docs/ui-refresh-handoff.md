# UI refresh — handoff (2026-07-24)

Handoff from a Cowork session that could **not** run `npm run build`, Playwright, or
`git push` (sandboxed, no macOS toolchain, no git write credentials). Everything below
was verified by reading rendered pages in a real browser + esbuild/cssnano parse checks,
except where explicitly marked unverified.

## Git state

- Local **`main`** is at **`b18cc8e`**, fast-forwarded from `rebuild/decision-rooms`.
- `origin/main` is **42 commits behind** local `main`. **Nothing has been pushed.**
- Three commits are this work:
  - `3cb3507` feat(ui): calm decision-room UI refresh + rooms overview
  - `fd3d5fe` fix(ui): make commenting discoverable, tour opt-in, maps legible
  - `b18cc8e` test(phase9): open the nav drawer before the mobile room switch
- Intentionally **not** committed: `.claude/settings.local.json` (CLAUDE.md rule) and the
  untracked `docs/frontend-design-skill/` (a copy of an Anthropic skill; kept on disk for
  reference only).
- Owner authorised pushing `main` despite the CLAUDE.md "do not push this branch" note.
  Merging to `main` publishes all 42 rebuild commits, not just the UI work.

## THE ONE OPEN FAILURE — RESOLVED 2026-07-28

`web/tests/phase10.spec.ts:63` failed at line 71 because of a **real product bug**, not a
flaky test or a stale seed store. The captured status was **403** (`{"error":"forbidden"}`)
immediately after the accept returned **200** — the membership the accept had just written
was gone milliseconds later.

Root cause: `writeLocks` in `web/src/server/persistence/json.ts` was a module-local `Map`.
Every JSON write is a whole-file read-modify-write and `withFileLock` is the only thing
serializing them. In `next dev`, `NextJsRequireCacheHotReloader` (dev-only, gated at
`next/dist/build/webpack-config.js`) purges `webpack-runtime.js` and every `app/`/`pages/`
entry from `require.cache` on each compilation's `afterEmit`, and routes compile on demand.
The next request re-runs this module with a fresh, empty lock map while an in-flight write
still holds the old one — two writers, two lock tables, no mutual exclusion, one silently
lost write. Fixed by hanging the table off `globalThis`, which survives cache purges.

Note the earlier guess that Next "bundles each route separately" is **wrong** — all route
bundles share one webpack module id and one runtime. Don't reintroduce that explanation.

`workers: 1` was also added to `playwright.config.ts`. The phase9/phase10 id namespaces are
disjoint (`10000000-…` vs `20000000-…`), so that is *not* the reason; the reason is that the
JSON adapter rewrites the whole file regardless of namespace, and cross-file parallelism
multiplies the on-demand compiles that trigger the churn above.

## Verification gate (must pass before `git push origin main`)

```bash
cd ~/projects/Viscollab/web
npm run build            # NEVER re-run since these commits — the previous build failed
                         # on a CSS bug that dev mode ignored, so do not skip it

PHASE9_E2E_DIR="$(mktemp -d /private/tmp/viscollab-e2e.XXXXXX)"
E2E_MODE=true E2E_OUTPUT_DIR="$PHASE9_E2E_DIR" COLLAB_JSON_DB_PATH="$PHASE9_E2E_DIR/state.json" npm run e2e:seed
E2E_MODE=true E2E_OUTPUT_DIR="$PHASE9_E2E_DIR" COLLAB_JSON_DB_PATH="$PHASE9_E2E_DIR/state.json" npx playwright test
```

Seed gotcha: the seed validates the **real** path, so use `/tmp`/`/private/tmp`, never
`$TMPDIR` (macOS resolves it to `/private/var/folders`, which the allowlist rejects).

## Local demo (no LLM tokens)

`bash web/scripts/dev-demo.sh` seeds a reusable store at `~/viscollab-data/state.json`,
then:

```bash
COLLAB_JSON_DB_PATH="$HOME/viscollab-data/state.json" npm run dev
```

Accounts: `owner`, `collaborator`, `commenter`, `viewer` — password `phase9-e2e-password`.
Includes a rich room ("Strategy Memo: Should We Sunset Anchor Classic?", artifact lifted
from the old `web/data/db.json`) whose plan populates **all six tabs**; the thin
"E2E strategy decision" room must keep that exact title because specs identify it by name.

## What changed, and why

Design direction lives in **`docs/ui-refresh-notes.md`** and is binding for future UI work:
calm executive light, one accent (`#4338ca`), Outfit display face used sparingly, 11px type
floor, signature = the BLUF/decision block. Shared primitives are in the "FOUNDATION" and
later marked sections of `web/src/app/decision-room.css`
(`dr-btn*`, `dr-input`, `dr-modal-*`, `dr-toast-*`, `dr-skeleton`, `dr-notice-*`), plus
`:focus-visible` and `prefers-reduced-motion` guards.

Surfaces: auth, workspace selector/nav, empty state, review rail, tabs, top bar, all modals
(team, workspace, invite, inbox, convert, surgical edit), and the legacy surfaces
(`Header`, the built-in demo document, `CommentSidebar`, `.vc-artifact` CSS).
`alert()` was replaced with an in-app toast.

Navigation/density: new `RoomsOverview` ("All rooms", cross-workspace); persistent desktop
sidebar (drawer on mobile); decision-outcome panel collapsed to a one-line summary;
header toolbar reduced to Version · Convert · Review · ⋯ · avatar.

**Commenting discoverability (important).** In a semantic decision room, comments are
started by **clicking a semantic node** (`[data-semantic-node-id]` → `useCommentLinks`
delegated click → composer "Commenting on: …"). Text-selection commenting exists **only**
on the legacy Source surface. The gesture worked but was invisible; fixed with a pointer
cursor plus rail copy. Worth a proper affordance later.

## Traps that already cost time

1. **Specs pin exact strings.** Any `getByRole`/`getByText`/`getByTitle`/`getByLabel`
   target is a contract: `"Convert Document"` (title), dialog `"Convert New Document"`,
   `"Paste HTML / Google Docs"`, `"Decision room"` (case-sensitive `exact: true`),
   `"Sign Up"` / `"Create Account"` as **buttons** (do not add `role="tab"`).
2. **Exactly one `<header>`** on a page — `page.locator("header")` is used with strict
   mode; a second one broke sign-in/sign-up helpers.
3. **Don't force the overview as the landing surface** — tests and product both expect a
   reload to resolve to a room. `isOverviewOpen` defaults to `false`.
4. **The header must contain the username in the DOM** (helpers assert it).
5. **A literal `*/` inside a CSS comment** (`dr-outcome-*/`) closed the comment early and
   broke the production build via cssnano. Dev mode did not catch it.
6. The mobile step in phase9 previously relied on the auto-starting tour holding the nav
   drawer open; the tour is now opt-in, so the drawer is opened explicitly.

## Known-good vs unverified

- **Verified in-browser:** all six tabs render real content; outcome panel collapse/expand;
  overflow + avatar menus; rooms overview → open room; comment composer opens on node click;
  tour no longer auto-launches; map labels legible.
- **Verified green (2026-07-28):** `app` tsc, `web` `npm run build`, `tsc --noEmit`,
  41/41 persistence tests, and the full Playwright suite **11/11 twice** on fresh seed dirs.

## Gate status (2026-07-28)

All gate items above now pass. Run the suite on a dedicated port
(`PLAYWRIGHT_PORT=3200 …`) if another worktree may be running it — a concurrent run in
`.claude/worktrees/` will otherwise collide on 3100 and produce misleading failures.

## Comment affordance (added 2026-07-28)

Semantic nodes now show an accent ring + tint and a small "Comment" tag on hover **and**
`:focus-visible` (`decision-room.css`, after the COLLAB-004 block). Three things there are
load-bearing — don't undo them:

1. The tag uses `content: "Comment" / ""`. The empty alt is required: the tag is generated on
   every node and only faded out, and `opacity: 0` does **not** remove content from the
   accessibility tree, so without it every node announces as "Comment &lt;node text&gt;".
2. No `border-radius` in the hover rule, and `.dr-chip.dr-link-active` restores `999px` —
   otherwise pill chips visibly square off the instant they are hovered.
3. The tag is suppressed on `.dr-table th` and `.dr-flow-card`. `.dr-flow-shell` is
   `overflow: hidden` for panning and auto-fit routinely parks cards flush against its edge
   (in the default 37-node map view, 3 of the 9 on-screen cards sit at 1px, including the
   root Decision node), so a tag hung 7px outside would be clipped in half.

## Suggested next steps

1. ~~Capture the real HTTP status in the phase10 invitation failure~~ — done, see above.
2. ~~Run the gate; push `main` only when green.~~ — done.
3. Remaining polish: tune the map auto-fit floor (currently `minZoom: 0.6`) once seen with
   real memos; the tradeoff matrix looks sparse because extraction yields one dimension —
   confirmed in-browser (one dimension column renders), so it is a data question, not UI.
4. **Known, not fixed:** `runtime.ts` caches `repositoryPromise` module-locally, so the
   bundler's two webpack layers (`(instrument)` via `instrumentation.node.ts` and `(rsc)` via
   routes) each build their own `pg.Pool` — 2 pools per process in production, and one leaked
   pool per compile in dev since `close()` is never called. Moving it to `globalThis` the way
   `json.ts` does was **tried and reverted**: it makes `phase10.spec.ts:74` return 503, because
   sharing a *stateful, layer-dependent* resource (unlike the inert lock map) means one failed
   init poisons every route process-wide with a permanently cached rejected promise. Any retry
   needs to not cache rejections, and needs its own verification.
5. **Filed separately:** `InvitationInbox.refresh()` has no request sequencing, and never
   clears `cards` on a failed refresh (a transient GET failure after a successful decline
   leaves a stale card with live buttons). The ordering race's only live trigger is the
   dev-only StrictMode double-mount; the failed-refresh half is production-reachable.
