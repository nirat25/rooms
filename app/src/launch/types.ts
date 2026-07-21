import type { Comment } from "../collab/comments.js";
import type { SemanticNode, SemanticNodeId } from "../semantic/types.js";

/** The fixed, truthful conversion boundaries shown by the Phase-10 client. */
export type LaunchConversionStage =
  | "reading_strategy_memo"
  | "extracting_decisions"
  | "mapping_tradeoffs"
  | "finding_risks"
  | "building_visual_decision_room";

export type LaunchProgressState = "started" | "completed" | "skipped";

export interface LaunchProgressEvent {
  schemaVersion: 1;
  type: "progress";
  sequence: number;
  stage: LaunchConversionStage;
  state: LaunchProgressState;
}

/** Ordered independently of timing. A UI must not invent transitions between these boundaries. */
export const LAUNCH_CONVERSION_STAGES: readonly LaunchConversionStage[] = [
  "reading_strategy_memo",
  "extracting_decisions",
  "mapping_tradeoffs",
  "finding_risks",
  "building_visual_decision_room",
] as const;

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

export interface LaunchResultEnvelope<Result> {
  schemaVersion: 1;
  type: "result";
  sequence: number;
  result: Result;
}

export interface LaunchErrorEnvelope {
  schemaVersion: 1;
  type: "error";
  sequence: number;
  /** Opaque, allowlisted code. Never expose provider or parser internals. */
  code: string;
}

export type LaunchStreamEnvelope<Result = unknown> =
  | LaunchProgressEvent
  | LaunchResultEnvelope<Result>
  | LaunchErrorEnvelope;

export type DecisionOutcomeStatus = "open" | "decided";

export type RelitigationReason =
  | "new_evidence"
  | "assumption_failed"
  | "execution_change"
  | "stakeholder_disagreement"
  | "other";

export const RELITIGATION_REASONS: readonly RelitigationReason[] = [
  "new_evidence",
  "assumption_failed",
  "execution_change",
  "stakeholder_disagreement",
  "other",
] as const;

export type RiskDisposition = "open" | "mitigated" | "accepted";

export const RISK_DISPOSITIONS: readonly RiskDisposition[] = [
  "open",
  "mitigated",
  "accepted",
] as const;

/**
 * Canonical runtime-outcome state. Timestamps are server generated epoch milliseconds;
 * it intentionally contains neither viewer identity nor engagement telemetry.
 */
export interface DecisionOutcomeSnapshot {
  status: DecisionOutcomeStatus;
  startedAt: number | null;
  firstDecidedAt: number | null;
  currentDecidedAt: number | null;
}

/** Append-only material action projection used by deterministic metric math. */
export interface DecisionOutcomeEvent {
  type: "decided" | "relitigated";
  occurredAt: number;
  reason?: RelitigationReason;
}

/** Explicit current disposition keyed to a current semantic risk node. */
export interface RiskDispositionSnapshot {
  semanticNodeId: SemanticNodeId;
  disposition: RiskDisposition;
}

/**
 * Narrow data projection accepted by calculateDecisionOutcomeMetrics.
 * It deliberately cannot carry reads, opens, dwell time, presence, scroll state, or user identity.
 */
export interface DecisionOutcomeMetricInput {
  outcome: DecisionOutcomeSnapshot;
  comments: readonly Pick<Comment, "feedbackType" | "lifecycle">[];
  semanticNodes: readonly Pick<SemanticNode, "id" | "kind">[];
  riskDispositions: readonly RiskDispositionSnapshot[];
  outcomeEvents: readonly DecisionOutcomeEvent[];
}

export interface DecisionOutcomeMetrics {
  timeToDecisionMs: number | null;
  blockersResolved: number;
  blockersOpen: number;
  unresolvedRisks: number;
  totalRisks: number;
  relitigationCount: number;
  wasRelitigated: boolean;
}

/** A direct-room-access-filtered input for the optional owner workspace roll-up. */
export interface WorkspaceRelitigationRoom {
  firstDecidedAt: number | null;
  relitigationCount: number;
}

export interface DateCohort {
  startsAt: number;
  endsAt: number;
}

export interface WorkspaceRelitigationMetrics {
  roomsDecided: number;
  roomsRelitigated: number;
  relitigationRate: number | null;
}
