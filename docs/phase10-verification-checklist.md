# Phase 10 — Verification Checklist

Status: **all agent-owned technical gates passed; human dogfood evidence pending**. This checklist maps the Phase-10 gate in
`docs/rebuild-architecture-phase10.md` §7 to reproducible evidence. A checkbox becomes true only
when the listed command or controlled run has completed and its evidence location is recorded.
Nothing in this document asserts a passing Phase-10 result yet.

## Evidence rules

- Record command output, deployment IDs, and redacted screenshots in an approved private evidence
  location. Do not commit secrets, credentials, cookies, room URLs, invite IDs, or document content.
- Do not count fixture, mock, local JSON, or canary records as human dogfood evidence.
- Preserve the Phase-9 blob mirror, dual-write safety window, backup branch, and legacy router.
  Phase-10 verification does not authorize their removal or a production-domain promotion.
- Use a fresh OS temporary directory for E2E state. Never target checked-in data.

## Deterministic and build gates

| Gate | Required proof | Command / method | Evidence location | Status |
|---|---|---|---|---|
| App contracts | launch types, conversion summary, outcome validator/state machine, metrics, privacy guard | `cd app && npm run typecheck && npm run build && npx vitest run` | Private Codex task output, 2026-07-21: 26 files / 392 tests after hosted regression fixes | ☑ Passed |
| Web persistence contracts | invitation, outcome, migration, direct-room IDOR, audit allowlist, JSON/Postgres coverage | `cd web && npm run test:persistence` | Private Codex task output, 2026-07-21: 41/41 | ☑ Passed |
| Web typecheck and production build | app dist is current; all routes compile | `cd web && npx tsc --noEmit && npm run build` | Private Codex task output, 2026-07-21 | ☑ Passed; existing CSS Custom Highlight optimizer warnings only |
| Existing semantic quality guard | only if pipeline prompt/order changes | `cd app && npm run extract -- tests/fixtures/founder-strategy-memo.md` with approved real-key procedure | Conversion orchestration and cancellation changed; model prompts and semantic pipeline order did not | ☑ Not required |

Before each web build after `app/src` changes, run `cd app && npm run build`; the web application
imports `app/dist`.

## Browser / real-auth gates

Use the guarded seed and real sign-in. The seed must refuse without its explicit safety variables.

```bash
PHASE10_E2E_DIR="$(mktemp -d /private/tmp/viscollab-phase10-e2e.XXXXXX)"
E2E_MODE=true E2E_OUTPUT_DIR="$PHASE10_E2E_DIR" COLLAB_JSON_DB_PATH="$PHASE10_E2E_DIR/state.json" npm run e2e:seed
E2E_MODE=true E2E_OUTPUT_DIR="$PHASE10_E2E_DIR" COLLAB_JSON_DB_PATH="$PHASE10_E2E_DIR/state.json" npx playwright test
```

| Scenario | Required assertion | Evidence location | Status |
|---|---|---|---|
| Pre-account invitation | matching account sees card after sign-up/sign-in and accepts it; unrelated account sees no card and direct accept is 403 | Private Codex task output, 2026-07-21, guarded real-auth Phase-10 Playwright suite | ☑ Passed |
| Invitation lifecycle | accept, decline, expiry, revoke, normalized-username collision; no membership before acceptance | Same run plus persistence contracts | ☑ Passed |
| Truthful conversion | five ordered streamed stages, exact result title/summary/counts before create; no timer-only progress | Same run | ☑ Passed |
| Semantic degradation | semantic failure offers labelled legacy review document with no semantic counts | Same run; browser response interception exercises the real result UI, deterministic orchestration test exercises the server failure path | ☑ Passed |
| Outcome roles | all can read; viewer has no mutations; collaborator can disposition risk but cannot decide; owner decides/relitigates | Same run | ☑ Passed |
| Revision durability | refresh preserves invitation/outcome/disposition; stale operation receives 409; revocation is immediate | Same run | ☑ Passed |
| Accessibility and responsive UI | keyboard/focus/reduced-motion, desktop, 375px with no root overflow | Same run | ☑ Passed |
| Legacy compatibility | raw-HTML room remains reachable and has no fabricated semantic-risk UI | Same run | ☑ Passed |

The guarded Phase-10 Playwright suite passed **8/8** on Chromium. The semantic-degradation browser
case intercepts only the conversion response to present a valid legacy checkpoint; server-side
degradation itself is covered by the orchestration contract test without adding a production fault
switch.

## Disposable PostgreSQL rehearsal

Run only against an explicit disposable database/schema using the established Phase-9 environment
procedure. Record the exact disposable target identifier privately, not in this repository.

| Gate | Required proof | Command / method | Evidence location | Status |
|---|---|---|---|---|
| Migration 002 | ordered checksummed apply succeeds | `cd web && npm run db:migrate` | Private Codex task output, 2026-07-21; checksum `a2839c8e…c3d1c2ff` | ☑ Passed |
| Idempotency | second apply skips already-applied migrations cleanly | repeat `npm run db:migrate` | Same isolated rehearsal | ☑ Passed |
| Backfill/parity | outcome rows start only from valid Live history; mirrors/revisions remain safe | `npm run db:backfill` then `npm run db:parity` | Private Codex task output: 0 eligible / 0 issues; parity 4/4 | ☑ Passed |
| Rollback window | pre-Phase-10 app can read blob state while additive rows remain intact; no schema/data deletion | `npm run db:rollback-verify` plus controlled rollback procedure | Private Codex task output: 9/9 checks; blob read exercised and table/dual-write state restored | ☑ Passed |
| Postgres round trips | invitation decline, outcome events, risk dispositions, safe audit metadata | persistence suite plus controlled canary fixture | Private Codex task output: revision 0→11; 3 outcome events, 1 risk disposition, mirror revision 11; direct-member IDOR and stale 409 passed | ☑ Passed |

## Authorized hosted preview canary and rollback

This section requires owner authorization for the target environment. It is not authorization for a
public production deployment, branch push, or cleanup.

| Gate | Required proof | Evidence location | Status |
|---|---|---|---|
| Configuration | preview uses Postgres over TLS, `NEXTAUTH_SECRET`, exact 002 ledger, no JSON fallback, zero open migration issues | Private Codex task output, 2026-07-21; table deployment `dpl_65ndyc7GAHjwCovKqnBSUE6XXFMn` | ☑ Passed: encrypted and certificate-authorized client transport; exact 2/2 ledger |
| Controlled real-account canary | conversion/result checkpoint, invitation lifecycle, role-scoped outcomes, refresh/conflict, revocation, legacy path | Protected alias `https://viscollab-phase10-canary.vercel.app`; redacted private evidence; final revision 16 | ☑ Passed |
| Privacy | no open/view/dwell/presence/scroll/read-receipt data in schema, routes, audits, or metrics | Deterministic privacy guard plus hosted response-schema traversal | ☑ Passed |
| Rollback drill | verified blob read path still serves mirrored core rooms; additive outcome rows are retained, not deleted | Rollback deployment `dpl_7PyZRcZqkAXnraDDUFyLQY8k3rkh`; private redacted evidence | ☑ Passed: 8/8 mirrors; semantic/legacy core, revocation, membership, and normalized outcomes survived |
| Preservation | blob mirror, dual-write setting, pre-migration backup branch, and legacy router remain present | Hosted rollback output and existing Phase-9 retained branch record | ☑ Passed: resting state `blob`, dual-write `TRUE`, zero open issues |

The hosted canary used five fresh real scrypt sessions and proved anonymous denial, all five ordered
conversion stages, exact pre-persistence counts (1 decision, 1 risk, 0 tradeoffs, 1 action), explicit
create, pre-account acceptance, decline/reinvite/revoke, role denials, first-Live outcome start,
risk mitigation, decide → relitigate → redecide, stale 409, and immediate membership revocation.
Canary records were retained; the temporary credential file was deleted after rollback verification.

Hosted-only findings fixed before the passing run:

- the Preview environment lacked `EXTRACT_MODEL`, while its OpenRouter path requires a
  vendor-qualified model identifier;
- the prior Preview `CONVERT_MODEL` returned HTTP 400, so both preview roles now use the verified
  `openai/gpt-4o-mini` identifier; production deployment settings were not changed;
- a real extraction returned JSON `null` for optional `recommendedOption`; runtime materialization
  now safely drops null/malformed references and nodes instead of throwing a `TypeError`;
- hosted semantic/build diagnostics are restricted to opaque error class, HTTP status, and fixed
  category—never provider messages, model output, prompts, or document content.

Negative operational finding: the old Phase-9 full backfill wrapper is not an appropriate rerun
after live dual-write accounts exist; its deterministic legacy account IDs can collide with an
already-normalized username. Migration 002 had already committed before that wrapper stopped, no
open migration issue was created, and the final Phase-10 verification used the additive migration,
exact ledger, existing parity evidence, table canary, and verified blob rollback path.

## Human dogfood gate

Use [`phase10-dogfood-observation.md`](phase10-dogfood-observation.md). The owner supplies real
documents and participants; agents do not manufacture this evidence.

| Gate | Required proof | Evidence location | Status |
|---|---|---|---|
| Real cycles | three real internal strategy decisions |  | ☐ Pending |
| Reviewer threshold | at least two real reviewers in each cycle |  | ☐ Pending |
| Comprehension check | voluntary 30-second decision/recommendation response recorded per reviewer |  | ☐ Pending |
| Honest classification | owner records open/decided and any relitigation/reason |  | ☐ Pending |
| Friction | conversion, invitation, review/outcome friction documented without inferring engagement |  | ☐ Pending |
| Final owner review | positioning/polish reviewed and a separate retention decision recorded before any removal |  | ☐ Pending |

## Exit decision record

| Item | Record |
|---|---|
| Date reviewed | 2026-07-21 |
| Technical gates complete? | ☑ Yes ☐ No |
| Human dogfood evidence complete? | ☐ Yes ☑ No |
| Open issues / negative findings | Three real owner-led cycles and final positioning/retention review remain; Phase-9 full backfill wrapper must not be rerun on the mature dual-write store without collision handling. |
| Owner decision | ☐ Continue ☐ Iterate ☐ Hold |
| Separate retention decision made? | ☐ Yes ☐ No |

Phase 10 is not complete until every required gate is evidenced. A passing technical suite does not
replace the three real cycles, and dogfood evidence does not authorize destructive cleanup.
