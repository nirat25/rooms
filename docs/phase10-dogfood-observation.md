# Phase 10 — Dogfood Observation and Baseline Template

Status: **template only**. This records owner-led internal dogfood evidence required by
`docs/rebuild-architecture-phase10.md` §§6–7. Complete it only with three real decision cycles;
do not use fixtures, canary records, test accounts, or inferred activity as evidence.

## Privacy boundary

Record only the fields below. Use a cycle label and reviewer aliases such as `R1` and `R2`; do not
record names, usernames, email addresses, room URLs/IDs, document text, viewing/open times, dwell
time, presence, scroll, tab selection, read receipts, or any other engagement signal. This sheet is
about explicit decisions and voluntary qualitative feedback, not reviewer surveillance.

## Cycle register

| Cycle | Date (YYYY-MM-DD) | Strategy decision label | Reviewer count | At least 2 real reviewers? | Outcome at observation | Relitigated after decision? | Evidence location |
|---|---|---|---:|---|---|---|---|
| 1 |  |  |  | ☐ Yes ☐ No | ☐ Open ☐ Decided | ☐ No ☐ Yes ☐ Not yet known |  |
| 2 |  |  |  | ☐ Yes ☐ No | ☐ Open ☐ Decided | ☐ No ☐ Yes ☐ Not yet known |  |
| 3 |  |  |  | ☐ Yes ☐ No | ☐ Open ☐ Decided | ☐ No ☐ Yes ☐ Not yet known |  |

`Evidence location` may point to a privately controlled note or screenshot set. It must not embed
credentials, invite links, or room content in this repository.

## Per-cycle observation sheet

Duplicate this section once for each row in the register.

### Cycle ___

| Field | Record |
|---|---|
| Date |  |
| Strategy decision label (short, non-sensitive) |  |
| Room kind | ☐ Decision room ☐ Legacy review document |
| Reviewer count |  |
| Reviewer aliases |  |
| Each reviewer had an authenticated account and direct membership | ☐ Yes ☐ No ☐ Blocked |
| Invitation path used | ☐ Existing-account invitation ☐ Pre-account invitation ☐ Not applicable |
| Invitation result | ☐ Accepted ☐ Declined ☐ Expired ☐ Revoked ☐ Blocked ☐ Not applicable |
| Conversion result observed | ☐ Decision room ☐ Legacy degradation ☐ Conversion failed ☐ Not applicable |
| Owner confirmed creation only after seeing result checkpoint | ☐ Yes ☐ No ☐ Not applicable |
| Explicit room outcome at observation | ☐ Open ☐ Decided |
| Outcome event observed | ☐ Mark Decided ☐ Mark Relitigated ☐ Neither |
| Relitigation classification | ☐ None ☐ New evidence ☐ Assumption failed ☐ Execution change ☐ Stakeholder disagreement ☐ Other ☐ Not yet known |
| If `Other`, confirm the closed `other` tag was used (no free-text reason is stored) | ☐ Confirmed |
| Outcome/risk disposition friction |  |

### 30-second comprehension check

Run this voluntarily with every real reviewer after they reach the room. Do not time or log their
navigation, reading, or screen behavior; record only their stated answer and whether it was given
within the 30-second check window.

Prompt: **“Within 30 seconds, what decision is this room asking the team to make, and what is the
recommended option or next decision?”**

| Reviewer alias | Answer captured (brief paraphrase) | Correct enough to identify the requested decision? | Answer within 30 seconds? | Follow-up clarification needed? |
|---|---|---|---|---|
| R1 |  | ☐ Yes ☐ No | ☐ Yes ☐ No | ☐ Yes ☐ No |
| R2 |  | ☐ Yes ☐ No | ☐ Yes ☐ No | ☐ Yes ☐ No |
| R3 (if used) |  | ☐ Yes ☐ No | ☐ Yes ☐ No | ☐ Yes ☐ No |

### Friction and qualitative notes

Mark all observed categories, then describe only the voluntary report or directly visible task
failure. Do not infer friction from silent behavior.

| Area | Categories | What happened / proposed follow-up |
|---|---|---|
| Conversion | ☐ progress language ☐ result title/summary ☐ count accuracy ☐ legacy degradation ☐ create confirmation ☐ none |  |
| Invitation | ☐ username matching ☐ sign-in/sign-up ☐ inbox discovery ☐ accept ☐ decline ☐ expiry/revoke ☐ none |  |
| Review | ☐ visual clarity ☐ comments ☐ reviewer verdicts ☐ risk disposition ☐ decision outcome ☐ mobile/keyboard ☐ none |  |
| Outcome | ☐ unclear ownership ☐ cannot decide ☐ relitigation reason ☐ risk disposition ☐ metric interpretation ☐ none |  |
| Other |  |  |

## Baseline report template

Status: **not established until the three real cycle sheets are complete.** This is a descriptive
baseline, not a claim of productivity, comprehension, adoption, or reduced relitigation. Never
populate it from automated fixtures, browser tests, canary accounts, or simulated conversion data.

### Evidence coverage

| Required evidence | Result | Source cycle(s) | Notes |
|---|---|---|---|
| Three real strategy decision cycles completed | ☐ Yes ☐ No |  |  |
| At least two real reviewers in every cycle | ☐ Yes ☐ No |  |  |
| 30-second comprehension checks recorded | ☐ Yes ☐ No |  |  |
| Explicit decision/relitigation classification recorded | ☐ Yes ☐ No |  |  |
| Conversion, invitation, and outcome friction recorded | ☐ Yes ☐ No |  |  |

### Explicit outcome summary

| Measure | Cycle 1 | Cycle 2 | Cycle 3 | Total / descriptive note |
|---|---:|---:|---:|---|
| Reviewers participating |  |  |  |  |
| Explicitly decided at observation |  |  |  |  |
| Explicitly relitigated after decision |  |  |  |  |
| Relitigation reason (if any) |  |  |  |  |
| Reviewers identifying the requested decision within 30 seconds |  |  |  |  |

### Honest findings

**What appeared to help:**

**What was unclear, slow, or blocked:**

**Negative or neutral findings:**

**Concrete follow-ups, each tied to an observed cycle:**

| Priority | Observation source | Proposed action | Owner decision needed? |
|---|---|---|---|
|  |  |  | ☐ Yes ☐ No |

### Interpretation guardrail

This report may state only what the three real cycles explicitly demonstrate. It must say **“No
baseline yet”** until all required evidence coverage rows are true. It must not claim improved
productivity, reader pull, faster decisions, lower relitigation, or causal lift without a separately
defined comparison period and owner review.
