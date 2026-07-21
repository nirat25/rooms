# Viscollab Rebuild — Architecture Brief (Phase 10: Lovable Launch Loop)

Date: **2026-07-21**. Status: **PROPOSED — owner approval required before implementation**.
This brief is subordinate to `docs/rebuild-architecture.md` §0 and the Phase-7, Phase-8, and
Phase-9 briefs where their contracts remain relevant. Once approved, it resolves ambiguity in
`docs/visual-decision-room-plan.md` Phase 10 and governs `LOOP-001..007`; where they conflict, this
brief wins.

The owner authorized this draft with the recommended defaults on 2026-07-21. That authorization
does **not** bind the brief or start implementation. Binding requires an explicit owner approval of
this document after review.

Phase 10 turns the technically complete decision room into a truthful, account-gated launch loop:
the import explains what it is actually doing, the result says what it found, reviewers can accept
in-app invitations, and teams can record whether a decision closed and stayed closed. It does not
open an external beta or broaden the product into analytics, email delivery, or surveillance.

## 0. Defaults accepted for this proposal

1. Scope includes the six planned Phase-10 outcomes: truthful conversion progress, a conversion
   result checkpoint, generated title/summary, account-required viewer invitations, explicit
   outcome metrics, and final naming/visual polish.
2. Invitations are **username-first and in-app**. Existing account/session and pending-invitation
   tables are reused. No email provider, OAuth expansion, anonymous link, bearer invite token, or
   public room URL is introduced.
3. “Time to decision” starts at the first Live publication and ends when the owner explicitly marks
   the room Decided. Reviewer verdicts do not silently close a room.
4. Working positioning is **“Visual decision rooms for strategy.”** `Viscollab` remains the code,
   repository, deployment, and package name; Phase 10 centralizes user-facing copy but performs no
   schema/package/URL rename.
5. Initial validation remains internal dogfood. The recommended first evidence set is three real
   decision cycles with at least two real reviewers per cycle. Humans supply the documents,
   reviewers, and qualitative findings; tests and agents may not fabricate them.
6. The Phase-9 blob mirror, pre-migration backup branch, raw-HTML legacy router, and dual-write
   safety window remain intact. Their removal is a separate owner retention decision.

## 1. Non-negotiable boundaries

1. **No surveillance.** Never persist room opens, reads, dwell time, presence, scroll position,
   hover, tab selection, progress viewing, invitation-page viewing, or “last seen.” No per-user
   engagement score, read receipt, chase score, or hidden proxy for them may be derived.
2. Outcome data comes only from material actions already visible to users: publish, explicit
   Decided/Relitigated commands, risk disposition, comment lifecycle, and invitation acceptance.
   Reads of outcome data create no audit event.
3. Every role still requires an authenticated account and direct room membership. Workspace
   navigation never grants room access. A pending invitation is not membership.
4. The LLM still emits semantic JSON or constrained HTML only. Conversion progress, result counts,
   outcome metrics, risk status, and visual projection are deterministic code—not model prose.
5. `SemanticArtifact` remains canonical and unversioned. Generated title and one-sentence summary
   reuse `artifact.title` and `artifact.bluf` (falling back to `artifact.thesis`); Phase 10 does not
   add a second title/summary model call or a competing summary record.
6. Legacy raw-HTML rooms remain on `DocumentSurface`. They may use the improved shared chrome and
   invitation flow, but they do not receive semantic risk metrics, a fabricated artifact, or
   decision-room visuals.
7. All Phase-10 mutations are narrow, revision-guarded, server-authorized, transactional, and
   audited with safe metadata. Clients never submit actors, timestamps, aggregate metrics, or whole
   outcome collections.
8. Production schema changes use an ordered checksummed migration and the existing startup ledger.
   Request paths never run DDL. The JSON adapter receives equivalent deterministic structures for
   local/E2E only.

## 2. Truthful conversion and result checkpoint

### 2.1 Pure launch contracts

Add a framework-free public entrypoint `htmlcollab-app/launch`:

```text
app/src/launch/types.ts
app/src/launch/conversion.ts
app/src/launch/metrics.ts
app/src/launch/validate.ts
app/src/launch/index.ts
```

The module contains only types, validation, and pure derivation. It imports semantic/comment types
but no React, Next, database, filesystem, or provider client.

```ts
export type LaunchConversionStage =
  | "reading_strategy_memo"
  | "extracting_decisions"
  | "mapping_tradeoffs"
  | "finding_risks"
  | "building_visual_decision_room";

export interface LaunchProgressEvent {
  schemaVersion: 1;
  type: "progress";
  sequence: number;
  stage: LaunchConversionStage;
  state: "started" | "completed" | "skipped";
}

export interface ConversionFindingCounts {
  decisions: number;
  risks: number;
  tradeoffs: number;
  actions: number;
}

export interface ConversionResultSummary {
  schemaVersion: 1;
  artifactId?: string;
  generatedTitle: string;
  oneSentenceSummary?: string;
  counts?: ConversionFindingCounts;
  roomKind: "decision_room" | "legacy";
  warnings: readonly string[];
}
```

`summarizeConversionResult(artifact, fallbackTitle, warnings)` is pure and total. For a valid
artifact it counts nodes by exact semantic kind and returns `artifact.title` plus
`artifact.bluf || artifact.thesis`. It never asks an LLM to recount its own output. A semantic
failure returns a clearly-labelled legacy result with no fake zero counts or decision summary.

### 2.2 Real progress boundaries, not a timer

Delete the current client timer that advances generic conversion steps after 1.2s/6s. It presents
inferred progress and is not allowed in Phase 10.

`POST /api/collab/convert` keeps its existing JSON response for compatibility. When the authenticated
client sends `Accept: application/x-ndjson`, it streams newline-delimited events with `private,
no-store`, `nosniff`, and monotonically increasing `sequence` values:

```ts
type LaunchStreamEnvelope =
  | LaunchProgressEvent
  | { schemaVersion: 1; type: "result"; sequence: number; result: ConvertResponse }
  | { schemaVersion: 1; type: "error"; sequence: number; code: string };
```

Events correspond to executed boundaries:

1. `reading_strategy_memo`: decode/ingest input into IR.
2. `extracting_decisions`: run semantic extraction.
3. `mapping_tradeoffs`: deterministically inspect option/tradeoff nodes and relationships.
4. `finding_risks`: deterministically inspect risk nodes and build result counts.
5. `building_visual_decision_room`: plan visuals and produce the constrained source HTML.

The web route uses one shared orchestration function for streamed and JSON modes. Mock mode follows
the same event contract using deterministic extraction. A semantic failure emits `skipped` for the
semantic-only stages, includes a sanitized warning, and may return a legacy review document if the
HTML conversion succeeded. An ingestion or HTML-conversion failure returns an opaque error and no
partial document. Cancellation propagates through `request.signal` where supported; it never writes
a document because conversion remains pre-persistence.

The UI renders the fixed five-step checklist from received events. Fast deterministic stages may
complete in the same paint; no artificial delay is added. If streaming is unavailable, the client
uses the same endpoint in JSON mode and shows only the current truthful coarse state plus the final
result—never simulated intermediate completion.

### 2.3 Result before persistence

Conversion becomes a two-step UI:

1. Convert and display `ConversionResultSummary`.
2. The owner confirms **Create decision room** (or **Create legacy review document** after semantic
   degradation), which calls the existing document-create boundary.

The result card displays the generated title, one-sentence summary, exact counts with correct
pluralization, warnings, and target room kind. For semantic documents the server derives the stored
document title from the validated `semanticArtifact.title`; it does not trust a conflicting browser
title. The summary remains `artifact.bluf`/`thesis`, not a duplicated database column. “As-is” HTML
bypasses semantic progress and is labelled as a legacy review document.

No document, audit event, metric, or agent run is created until the owner confirms. Closing the
modal discards the ephemeral result.

## 3. Account-required viewer invitation flow

### 3.1 Primary flow

The primary room action is **Invite reviewer** and creates a seven-day pending `viewer` invitation
for a normalized username. Existing Team Settings remains the advanced owner surface for commenter
or collaborator roles. Copy says “Create invitation,” not “Send email,” because Phase 10 has no
delivery provider.

After sign-in/sign-up, an account sees an invitation inbox containing only pending, unexpired
invitations whose normalized username matches that account. The recipient explicitly accepts or
declines. Acceptance uses the existing transaction to create direct room membership; decline/revoke
does not create membership. The repository projects `expiresAt <= now` as expired without mutating
on read, and acceptance rejects it. Phase 10 adds no cleanup scheduler.

For a pre-account invite, the owner may copy non-secret instructions containing the product URL and
invited username. There is no room ID, membership token, or bearer secret in the URL. Signing up with
the matching username reveals the invitation after authentication.

### 3.2 Server boundary

Add authenticated routes with strict allowlists:

- `GET /api/invitations` — returns safe pending invitation cards for the caller only.
- `PUT /api/invitations/:id/accept` — matching account only; revision conflict refreshes the card.
- `PUT /api/invitations/:id/decline` — matching account only; records a material status change.

The repository resolves the caller’s normalized username from immutable `accountId`; no route
accepts an account/username query parameter. A safe card may include invitation ID, intended role,
expiry, inviter display name, workspace name, room title/kind, and current revision. It never
includes membership lists, room content, semantic nodes, comments, or audit history before
acceptance.

Invitation creation/acceptance/decline/revocation are audited. Listing and viewing invitations are
not. Existing immediate membership revocation behavior remains unchanged.

## 4. Explicit decision outcomes and non-surveillance metrics

### 4.1 Lifecycle semantics

Reviewer verdicts and room outcome are separate concepts:

- Verdicts remain per-reviewer `approve | changes | block | null`.
- A decision room outcome is `open | decided` and is controlled only by an owner.
- `DecisionNode.status` remains source-extracted memo content. It is not runtime workflow state and
  never starts/stops a metric; only the explicit persisted outcome commands do that.
- The measurement clock starts at the first Live publication. A Draft cannot be marked Decided.
- **Mark Decided** closes the current decision cycle and records an append-only event.
- **Mark Relitigated** is available only on a decided room, requires a reason tag, reopens the room,
  and records an append-only event. It never edits or deletes the earlier decision event.

Relitigation reasons are a closed non-prose enum:

```ts
type RelitigationReason =
  | "new_evidence"
  | "assumption_failed"
  | "execution_change"
  | "stakeholder_disagreement"
  | "other";
```

Risks use explicit disposition rather than an inferred “reviewed” signal:

```ts
type RiskDisposition = "open" | "mitigated" | "accepted";
```

Every semantic risk defaults to `open`. Collaborators and owners may set a disposition on a valid
current risk-node ID. A missing/removed node is excluded from the current metric but retained in
audit/event history; Phase 10 does not version the artifact to force a historical remap.

### 4.2 Additive persistence

Migration `002_phase10_outcomes.sql` extends `invitation_status` with `declined` and adds only
normalized, FK-constrained tables:

| Table | Purpose / invariants |
|---|---|
| `decision_outcomes` | one row per decision-room document; `open|decided`; first-Live start, first/current decided timestamps, updater |
| `decision_outcome_events` | append-only `decided|relitigated` events with actor, timestamp, and allowlisted reason |
| `risk_dispositions` | document + semantic-node composite key; `open|mitigated|accepted`; updater/timestamp |

There is no generic analytics-event table and no stored aggregate. Migration backfills
`decision_outcomes.started_at` from the earliest existing Live version where present; it does not
invent a decided time, risk disposition, or relitigation event.

Outcome rows remain normalized even while the Phase-9 room reader is in `blob` mode. Outcome
commands still lock/increment the canonical document revision and update the verified room mirror’s
revision in the same transaction. The blob mirror is not extended into a second outcome database.
A Phase-10 app rollback may continue reading core room state from the blob while retaining outcome
rows; rolling all the way back to a pre-Phase-10 app hides—but does not delete—the additive outcome
data.

The JSON adapter stores equivalent top-level outcome/event/disposition collections for deterministic
local/E2E coverage. Production remains Postgres-only.

### 4.3 Capabilities and commands

Extend the server capability matrix:

| Capability | viewer | commenter | collaborator | owner |
|---|---:|---:|---:|---:|
| `outcome.read` | yes | yes | yes | yes |
| `risk.disposition_manage` | — | — | yes | yes |
| `decision.outcome_manage` | — | — | — | yes |

Add a dedicated command route, not whole-room writes:

- `markDecisionDecided`
- `markDecisionRelitigated { reason }`
- `setRiskDisposition { semanticNodeId, disposition }`

Every command takes `documentId` and `expectedRevision`, verifies direct membership and semantic
room kind, increments revision exactly once, writes safe audit metadata, and returns a fresh outcome
snapshot plus revision. Publishing the first Live version initializes `startedAt` transactionally.

Add `GET /api/collab/outcomes?documentId=…`. It requires direct membership and returns a validated
snapshot/metric projection. It never accepts a role or workspace-derived authorization claim.

### 4.4 Deterministic metric definitions

`htmlcollab-app/launch` computes metrics from canonical snapshots:

```ts
interface DecisionOutcomeMetrics {
  timeToDecisionMs: number | null;
  blockersResolved: number;
  blockersOpen: number;
  unresolvedRisks: number;
  totalRisks: number;
  relitigationCount: number;
  wasRelitigated: boolean;
}
```

- `timeToDecisionMs` = `firstDecidedAt - startedAt`; null until both exist. It never uses room-open
  or reviewer activity time.
- A blocker is a comment whose `feedbackType === "flag"`. `blockersResolved` and `blockersOpen`
  derive from its lifecycle; repeated resolve/reopen history does not double-count the thread.
- `unresolvedRisks` = current semantic risk nodes with missing/`open` disposition.
- `relitigationCount` = append-only relitigated events. `wasRelitigated` is count > 0.
- Workspace relitigation rate, when shown, is `rooms with >=1 relitigation / rooms with a first
  decided event` for a declared date cohort. Aggregation includes only rooms the caller can access;
  no workspace membership shortcut may reveal a room.

The first UI is a compact per-room **Decision outcome** panel. An optional workspace roll-up is
owner-only and filtered to direct room memberships. The UI shows raw counts/durations and “No
baseline yet” until real dogfood supplies comparison periods. It must not claim productivity lift,
reader pull, or reduced relitigation from fixture/canary data.

## 5. Naming and launch polish

Centralize visible product copy in a small web-only module (for example
`web/src/product-copy.ts`) with:

```ts
{
  productName: "Viscollab",
  category: "Visual decision rooms",
  positioning: "Visual decision rooms for strategy"
}
```

This is a content boundary, not a runtime tenant-branding system. Routes, package names, database
objects, deployment URLs, and artifact schema names do not change.

The Phase-10 polish set is deliberately bounded:

- replace remaining dark/glass conversion/create/team modal and tour chrome with the established
  calm light decision-room tokens (`BACK-016`);
- default `VisualTabs` to the first enabled tab (`BACK-013`);
- stop polling guessed `doc-1` for a fresh account (`BACK-017`);
- add submit-side comment/reply capability checks as defense in depth (`BACK-018`);
- tune TradeoffMatrix comment badges (`BACK-019`);
- add proper RiskMap table/row/cell accessibility semantics (`BACK-009`);
- label the existing verdict block **Reviewer verdicts** and the new lifecycle block **Decision
  outcome**, removing the current ambiguous “Decision status” wording;
- verify focus order, reduced-motion behavior, keyboard operation, empty/error/loading states, and
  375px layout for every new flow.

Graph-layout redesign, extraction-model changes, arbitrary theme customization, and the rest of the
backlog remain deferred unless one of the three real dogfood cycles produces a concrete failure.

## 6. Implementation sequence

### `LOOP-001` — launch contracts `[AGENT]`

Add `htmlcollab-app/launch` types, validation, deterministic conversion-summary derivation, metric
calculation, and exhaustive tests. Build `app/dist` before web work.

### `LOOP-002` — truthful conversion loop `[AGENT]`

Refactor conversion into shared JSON/NDJSON orchestration; remove timer progress; add the five-stage
checklist and result-confirmation card; derive semantic title/summary/counts; retain explicit legacy
degradation.

### `LOOP-003` — invitation inbox `[AGENT]`

Add caller-scoped pending-invitation reads, accept/decline commands, owner Invite reviewer UX, and
post-login/signup inbox. Preserve advanced role management and Phase-9 revocation rules.

### `LOOP-004` — outcome persistence and commands `[AGENT]`

Add migration 002, repository/fake/JSON/Postgres support, new capabilities, explicit decision/risk
commands, audit allowlists, first-Live start initialization, and rollback-safe revision handling.

### `LOOP-005` — outcome UI and metrics `[AGENT]`

Add the per-room outcome panel, owner Decided/Relitigated controls, collaborator/owner risk
dispositions, deterministic metrics, and accessible empty/no-baseline states. Add only the filtered
workspace roll-up if the per-room contract and IDOR tests are green first.

### `LOOP-006` — naming and bounded polish `[AGENT]`

Centralize working positioning and complete only the named polish/backlog set in §5. Preserve the
legacy review router and avoid unrelated redesign.

### `LOOP-007` — launch verification and dogfood handoff `[HYBRID]`

Agent work: deterministic suites, real-auth E2E, production build, disposable PostgreSQL migration
rehearsal, hosted preview canary/rollback proof, a structured three-cycle observation sheet, and a
baseline report template.

Human work: provide three real strategy decisions, at least two real reviewers per cycle, run the
30-second comprehension check, classify any relitigation honestly, and record qualitative friction.
No agent may fabricate completion of this human evidence.

## 7. Test strategy and phase gate

### 7.1 Deterministic

- conversion summary counts every semantic kind exactly, pluralizes safely, and degrades without
  fake counts;
- progress events are ordered, monotonic, emitted from real boundaries, and contain no timer-only
  transitions;
- outcome validator/state machine rejects Draft decision, duplicate/no-op transitions, relitigation
  before decision, unknown reasons, non-risk node dispositions, stale revisions, and unknown roles;
- metric math covers no Live version, first decision, reopen/redecision, comment reopen, missing risk
  disposition, removed semantic node, empty cohort, and date cohort boundaries;
- complete role × new-capability matrix and direct-room IDOR denial;
- invitation list/accept/decline/expiry/revoke and normalized-username collision behavior;
- audit allowlists contain only material events and safe metadata;
- **privacy schema guard:** no table/type/route field for view/open/dwell/presence/scroll/last-seen/read
  receipt, and metric code has no input capable of representing those signals;
- JSON/Postgres round trips, migration checksum/idempotency, blob-read + dual-write revision safety,
  and pre-Phase-10 app rollback retaining additive rows.

### 7.2 Browser

- real signup/sign-in receives and accepts a pre-account viewer invitation; a different account gets
  no card and direct accept returns 403;
- conversion displays five truthful stages from streamed events, then the generated title/summary
  and exact counts before document creation;
- semantic failure clearly offers a legacy document without semantic counts;
- viewer sees metrics but no mutation controls; collaborator can disposition risks but cannot mark
  Decided; owner can decide/relitigate; revocation takes effect immediately;
- refresh preserves outcomes, dispositions, invitation status, and revision conflicts;
- keyboard, focus, reduced motion, desktop, and 375px/no-root-overflow checks pass;
- raw-HTML legacy room remains reachable and receives no semantic-risk UI.

### 7.3 Eval and manual

There is no new LLM quality rubric: generated title/summary/counts reuse the already-validated
semantic artifact. Run the existing extraction/grounding eval if pipeline code changes model prompts
or ordering enough to affect output.

Manual/human evidence:

- one real conversion confirms the progress language matches perceived work and the result summary
  is useful rather than decorative;
- three real internal decision cycles, each with at least two real reviewers;
- reviewer can state the requested decision within 30 seconds on a real memo;
- owner records whether each cycle was decided or relitigated and documents top friction honestly.

### 7.4 Exit gate

Phase 10 exits only when all are true:

1. `LOOP-001..007` agent work is reviewed against this brief; app/web typecheck, build, deterministic
   suites, and real-auth desktop/mobile E2E are green.
2. Migration 002 passes disposable-Postgres apply/idempotency/rollback rehearsal, then an authorized
   hosted TLS preview canary. No open migration issue, blob-mirror failure, or secret/JSON fallback.
3. Conversion has no simulated progress timer; a real run proves ordered events and accurate final
   title/summary/counts before persistence.
4. Invitation acceptance, expiry, decline/revoke, role controls, 401/403/409, and immediate
   membership revocation pass with real accounts.
5. Metric fixtures and UI contain only explicit outcome signals; the privacy schema guard passes;
   no engagement/surveillance event exists.
6. The owner completes the three real cycles and 30-second checks. Results may be negative; they
   must be documented, not optimized away.
7. The owner reviews the final positioning/polish and makes a later explicit retention decision
   before any blob mirror, backup branch, or legacy data is removed. Phase-10 completion itself does
   not authorize removal.

## 8. Non-goals

- email delivery, magic links, OAuth/provider expansion, anonymous/public rooms, or bearer invite
  URLs;
- external beta, pricing, billing, marketing site, SEO, or generalized onboarding experiments;
- read receipts, attention/engagement dashboards, per-reviewer performance, notification tracking,
  presence, or live collaboration;
- automatic decision closure from verdicts, automatic relitigation inference, sentiment scoring, or
  AI judgment of comment “substance”;
- knowledge graph, cross-room relationship graph, semantic artifact versioning, Google Docs sync,
  or major-rethink editing inside the artifact;
- new agent personas, background agents, autonomous follow-ups, or model-generated metrics;
- arbitrary layout controls, graph redesign without dogfood evidence, full design-system rewrite, or
  deletion of `DocumentSurface`;
- blob-mirror removal, destructive legacy cleanup, production-domain promotion, or branch push
  without separate owner authorization.

## 9. Approval record

To bind this proposal, the owner must explicitly approve `docs/rebuild-architecture-phase10.md`.
On approval, update the header to **BINDING for Phase 10**, record the approval date in
`docs/rebuild-status.md`, and begin with `LOOP-001`. Approval does not authorize a production-domain
deployment, push, destructive cleanup, email/provider spend, or external rollout.
