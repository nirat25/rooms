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

## THE ONE OPEN FAILURE — start here

`web/tests/phase10.spec.ts:63` "a real pre-account signup sees and accepts only its
username invitation" fails at **line 71**:

```
expect((await roomState(context, INVITE_ROOM)).revision).toBeGreaterThanOrEqual(1);
// -> expect(response.ok()).toBeTruthy() received false
```

What is known:

- The UI half **succeeded**: invitation was pending (line 67), Accept clicked, inbox
  hidden (69), room visible in the nav (70). Only the immediately following
  `GET /api/collab?documentId=...` came back not-ok.
- The full suite was **11/11 green** at `3cb3507`. The delta since (`fd3d5fe`, `b18cc8e`)
  is CSS, the tour effect removal, rail copy, a nav label, and map zoom —
  `git diff 3cb3507..HEAD -- web/src | grep -iE "invit|member|accept|revision|capabilit"`
  returns **nothing**. Server code on this path is unchanged.
- Leading hypotheses, untested: (a) stale/partially-consumed seed store from a reused
  `PHASE9_E2E_DIR`; (b) a pre-existing race between the accept write and the immediate
  read. The HTTP status code was never captured — **get it first** (log
  `response.status()` or read the saved `error-context.md`).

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
- **Verified green:** full Playwright suite 11/11 at `3cb3507`'s content.
- **Unverified:** `npm run build` since these commits; the suite since `fd3d5fe`/`b18cc8e`;
  anything in production.

## Suggested next steps

1. Capture the real HTTP status in the phase10 invitation failure; fix or confirm flake.
2. Run the gate above; push `main` only when green.
3. Optional polish: a visible hover affordance ("Comment") on semantic nodes; tune the map
   auto-fit floor (currently `minZoom: 0.6`) once seen with real memos; the tradeoff matrix
   looks sparse because extraction yields one dimension — a data question, not UI.
