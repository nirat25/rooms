import { describe, expect, it } from "vitest";
import type { SemanticArtifact } from "../../src/semantic/types.js";
import {
  calculateDecisionOutcomeMetrics,
  calculateWorkspaceRelitigationMetrics,
  formatConversionFindingCount,
  summarizeConversionResult,
  validateConversionResultSummary,
  validateDecisionOutcomeSnapshot,
  validateLaunchProgressEvents,
  validateLaunchStream,
  validatePrivacySafeMetricInput,
} from "../../src/launch/index.js";

function artifact(): SemanticArtifact {
  return {
    schemaVersion: 1,
    id: "artifact_launch",
    sourceFile: "memo.md",
    title: "Choose the launch path",
    bluf: "Adopt the narrower path this quarter.",
    thesis: "The narrow path reduces execution risk.",
    primaryDecisionId: "decision_1",
    extractedBy: "mock",
    nodes: [
      {
        id: "decision_1", kind: "decision", title: "Launch path", summary: "Choose a path.",
        question: "Which path should we take?", sourceStatus: "explicit", sourceRefs: [{ quote: "Which path?" }],
      },
      {
        id: "risk_1", kind: "risk", title: "Schedule risk", summary: "The schedule may slip.",
        sourceStatus: "explicit", sourceRefs: [{ quote: "Schedule may slip." }],
      },
      {
        id: "risk_2", kind: "risk", title: "Cost risk", summary: "Costs may rise.",
        sourceStatus: "explicit", sourceRefs: [{ quote: "Costs may rise." }],
      },
      {
        id: "tradeoff_1", kind: "tradeoff", title: "Speed", summary: "Speed versus certainty.", dimension: "speed",
        sourceStatus: "explicit", sourceRefs: [{ quote: "Speed versus certainty." }],
      },
      {
        id: "action_1", kind: "action", title: "Run pilot", summary: "Run the pilot.",
        sourceStatus: "explicit", sourceRefs: [{ quote: "Run the pilot." }],
      },
    ],
  };
}

describe("Phase-10 conversion result contract", () => {
  it("derives title, BLUF fallback, and exact semantic-kind counts", () => {
    expect(summarizeConversionResult(artifact(), "Fallback title", ["Grounding needs review"])).toEqual({
      schemaVersion: 1,
      artifactId: "artifact_launch",
      generatedTitle: "Choose the launch path",
      oneSentenceSummary: "Adopt the narrower path this quarter.",
      counts: { decisions: 1, risks: 2, tradeoffs: 1, actions: 1 },
      roomKind: "decision_room",
      warnings: ["Grounding needs review"],
    });

    const noBluf = artifact();
    noBluf.bluf = "";
    expect(summarizeConversionResult(noBluf, "Fallback title").oneSentenceSummary)
      .toBe("The narrow path reduces execution risk.");
    expect(formatConversionFindingCount("risks", 1)).toBe("1 risk");
    expect(formatConversionFindingCount("risks", 2)).toBe("2 risks");
  });

  it("degrades invalid semantic output to a clearly labelled legacy result with no fake counts", () => {
    const summary = summarizeConversionResult({ schemaVersion: 1 }, "Imported memo", ["Safe warning"]);
    expect(summary).toMatchObject({
      schemaVersion: 1,
      generatedTitle: "Imported memo",
      roomKind: "legacy",
    });
    expect(summary.artifactId).toBeUndefined();
    expect(summary.oneSentenceSummary).toBeUndefined();
    expect(summary.counts).toBeUndefined();
    expect(summary.warnings[0]).toContain("legacy review document");
    expect(validateConversionResultSummary(summary)).toEqual({ valid: true, errors: [] });
    expect(validateConversionResultSummary({ ...summary, counts: { risks: -1 } }).valid).toBe(false);
  });
});

describe("Phase-10 truthful progress contract", () => {
  const orderedProgress = [
    { schemaVersion: 1, type: "progress", sequence: 1, stage: "reading_strategy_memo", state: "started" },
    { schemaVersion: 1, type: "progress", sequence: 2, stage: "reading_strategy_memo", state: "completed" },
    { schemaVersion: 1, type: "progress", sequence: 3, stage: "extracting_decisions", state: "started" },
    { schemaVersion: 1, type: "progress", sequence: 4, stage: "extracting_decisions", state: "completed" },
    { schemaVersion: 1, type: "progress", sequence: 5, stage: "mapping_tradeoffs", state: "skipped" },
  ] as const;

  it("accepts ordered real-boundary events and semantic degradation skips", () => {
    expect(validateLaunchProgressEvents(orderedProgress)).toEqual({ valid: true, errors: [] });
    expect(validateLaunchStream([
      ...orderedProgress,
      { schemaVersion: 1, type: "result", sequence: 6, result: { ok: true } },
    ])).toEqual({ valid: true, errors: [] });
  });

  it("rejects non-monotonic sequences, backward stages, and terminal events followed by work", () => {
    const badOrder = [orderedProgress[0], orderedProgress[1], {
      schemaVersion: 1, type: "progress", sequence: 2, stage: "reading_strategy_memo", state: "started",
    }];
    expect(validateLaunchProgressEvents(badOrder).valid).toBe(false);
    expect(validateLaunchStream([
      ...orderedProgress,
      { schemaVersion: 1, type: "error", sequence: 6, code: "conversion_failed" },
      { schemaVersion: 1, type: "progress", sequence: 7, stage: "finding_risks", state: "skipped" },
    ]).valid).toBe(false);
  });
});

describe("Phase-10 outcome metric contract", () => {
  const input = {
    outcome: { status: "decided", startedAt: 1_000, firstDecidedAt: 4_600, currentDecidedAt: 4_600 },
    comments: [
      { feedbackType: "flag", lifecycle: "resolved" },
      { feedbackType: "flag", lifecycle: "open" },
      { feedbackType: "approve", lifecycle: "resolved" },
    ],
    semanticNodes: [
      { id: "risk_1", kind: "risk" },
      { id: "risk_2", kind: "risk" },
      { id: "claim_1", kind: "claim" },
    ],
    riskDispositions: [{ semanticNodeId: "risk_1", disposition: "mitigated" }],
    outcomeEvents: [
      { type: "decided", occurredAt: 4_600 },
      { type: "relitigated", occurredAt: 8_000, reason: "new_evidence" },
      { type: "decided", occurredAt: 9_000 },
    ],
  } as const;

  it("uses only explicit material actions and current semantic risks", () => {
    expect(validatePrivacySafeMetricInput(input)).toEqual({ valid: true, errors: [] });
    expect(calculateDecisionOutcomeMetrics(input)).toEqual({
      timeToDecisionMs: 3_600,
      blockersResolved: 1,
      blockersOpen: 1,
      unresolvedRisks: 1,
      totalRisks: 2,
      relitigationCount: 1,
      wasRelitigated: true,
    });
  });

  it("handles no Live/first decision, reopened comments, and removed risk disposition records", () => {
    expect(calculateDecisionOutcomeMetrics({
      ...input,
      outcome: { status: "open", startedAt: null, firstDecidedAt: null, currentDecidedAt: null },
      comments: [{ feedbackType: "flag", lifecycle: "open" }],
      semanticNodes: [{ id: "risk_current", kind: "risk" }],
      riskDispositions: [{ semanticNodeId: "risk_removed", disposition: "accepted" }],
      outcomeEvents: [],
    })).toMatchObject({
      timeToDecisionMs: null,
      blockersResolved: 0,
      blockersOpen: 1,
      unresolvedRisks: 1,
      totalRisks: 1,
      relitigationCount: 0,
      wasRelitigated: false,
    });
  });

  it("calculates an explicit first-decision date cohort with a null empty denominator", () => {
    expect(calculateWorkspaceRelitigationMetrics([
      { firstDecidedAt: 10, relitigationCount: 1 },
      { firstDecidedAt: 15, relitigationCount: 0 },
      { firstDecidedAt: 20, relitigationCount: 2 },
      { firstDecidedAt: null, relitigationCount: 10 },
    ], { startsAt: 10, endsAt: 20 })).toEqual({
      roomsDecided: 2,
      roomsRelitigated: 1,
      relitigationRate: 0.5,
    });
    expect(calculateWorkspaceRelitigationMetrics([], { startsAt: 10, endsAt: 20 }).relitigationRate).toBeNull();
  });

  it("rejects invalid lifecycle timestamp combinations and telemetry-bearing metric inputs", () => {
    expect(validateDecisionOutcomeSnapshot({
      status: "decided", startedAt: 10, firstDecidedAt: 5, currentDecidedAt: 5,
    }).valid).toBe(false);
    expect(validatePrivacySafeMetricInput({ ...input, dwellMs: 500 }).valid).toBe(false);
    expect(validatePrivacySafeMetricInput({
      ...input,
      comments: [{ feedbackType: "flag", lifecycle: "open", openedAt: 1 }],
    }).valid).toBe(false);
  });
});
