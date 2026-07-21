import {
  LAUNCH_CONVERSION_STAGES,
  RELITIGATION_REASONS,
  RISK_DISPOSITIONS,
  type DecisionOutcomeMetricInput,
  type DecisionOutcomeSnapshot,
  type ConversionFindingCounts,
  type ConversionResultSummary,
  type LaunchConversionStage,
  type LaunchProgressEvent,
  type LaunchStreamEnvelope,
  type RelitigationReason,
  type RiskDispositionSnapshot,
} from "./types.js";

export interface LaunchValidationResult {
  valid: boolean;
  errors: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteTimestamp(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return Number.isInteger(value) && typeof value === "number" && value > 0;
}

function hasOnlyKeys(record: Record<string, unknown>, allowed: readonly string[], path: string, errors: string[]): void {
  for (const key of Object.keys(record)) {
    if (!allowed.includes(key)) errors.push(`${path} contains unsupported field "${key}"`);
  }
}

function isStage(value: unknown): value is LaunchConversionStage {
  return typeof value === "string" && (LAUNCH_CONVERSION_STAGES as readonly string[]).includes(value);
}

export function validateLaunchProgressEvent(value: unknown): LaunchValidationResult {
  const errors: string[] = [];
  if (!isRecord(value)) return { valid: false, errors: ["progress event is not an object"] };
  if (value.schemaVersion !== 1) errors.push("progress event schemaVersion must be 1");
  if (value.type !== "progress") errors.push("progress event type must be progress");
  if (!isPositiveInteger(value.sequence)) errors.push("progress event sequence must be a positive integer");
  if (!isStage(value.stage)) errors.push("progress event stage is invalid");
  if (value.state !== "started" && value.state !== "completed" && value.state !== "skipped") {
    errors.push("progress event state is invalid");
  }
  return { valid: errors.length === 0, errors };
}

export function validateConversionFindingCounts(value: unknown): LaunchValidationResult {
  const errors: string[] = [];
  if (!isRecord(value)) return { valid: false, errors: ["conversion finding counts are not an object"] };
  hasOnlyKeys(value, ["decisions", "risks", "tradeoffs", "actions"], "conversion finding counts", errors);
  for (const kind of ["decisions", "risks", "tradeoffs", "actions"] as const) {
    if (!Number.isInteger(value[kind]) || typeof value[kind] !== "number" || value[kind] < 0) {
      errors.push(`conversion finding counts ${kind} must be a nonnegative integer`);
    }
  }
  return { valid: errors.length === 0, errors };
}

export function validateConversionResultSummary(value: unknown): LaunchValidationResult {
  const errors: string[] = [];
  if (!isRecord(value)) return { valid: false, errors: ["conversion result summary is not an object"] };
  hasOnlyKeys(
    value,
    ["schemaVersion", "artifactId", "generatedTitle", "oneSentenceSummary", "counts", "roomKind", "warnings"],
    "conversion result summary",
    errors,
  );
  if (value.schemaVersion !== 1) errors.push("conversion result summary schemaVersion must be 1");
  if (typeof value.generatedTitle !== "string" || value.generatedTitle.trim() === "") errors.push("conversion result summary generatedTitle is required");
  if (value.oneSentenceSummary !== undefined && typeof value.oneSentenceSummary !== "string") errors.push("conversion result summary oneSentenceSummary must be a string");
  if (value.artifactId !== undefined && (typeof value.artifactId !== "string" || value.artifactId.trim() === "")) errors.push("conversion result summary artifactId must be a string");
  if (value.roomKind !== "decision_room" && value.roomKind !== "legacy") errors.push("conversion result summary roomKind is invalid");
  if (!Array.isArray(value.warnings) || value.warnings.some((warning) => typeof warning !== "string")) errors.push("conversion result summary warnings must be string array");
  if (value.counts !== undefined) errors.push(...validateConversionFindingCounts(value.counts).errors);
  if (value.roomKind === "decision_room") {
    if (typeof value.artifactId !== "string") errors.push("decision-room result requires artifactId");
    if (value.counts === undefined) errors.push("decision-room result requires counts");
  } else if (value.artifactId !== undefined || value.oneSentenceSummary !== undefined || value.counts !== undefined) {
    errors.push("legacy result cannot contain semantic artifact, summary, or counts");
  }
  return { valid: errors.length === 0, errors };
}

/** Validates strict sequence monotonicity, canonical stage order, and per-stage transitions. */
export function validateLaunchProgressEvents(events: readonly unknown[]): LaunchValidationResult {
  const errors: string[] = [];
  let previousSequence = 0;
  let previousStageIndex = -1;
  const states = new Map<LaunchConversionStage, "started" | "terminal">();

  for (const [index, raw] of events.entries()) {
    const result = validateLaunchProgressEvent(raw);
    if (!result.valid) {
      errors.push(...result.errors.map((error) => `event ${index}: ${error}`));
      continue;
    }
    const event = raw as LaunchProgressEvent;
    if (event.sequence <= previousSequence) errors.push(`event ${index}: sequence must be strictly increasing`);
    previousSequence = event.sequence;
    const stageIndex = LAUNCH_CONVERSION_STAGES.indexOf(event.stage);
    if (stageIndex < previousStageIndex) errors.push(`event ${index}: stages must be in canonical order`);
    previousStageIndex = Math.max(previousStageIndex, stageIndex);

    const prior = states.get(event.stage);
    if (event.state === "started") {
      if (prior !== undefined) errors.push(`event ${index}: stage ${event.stage} may start only once`);
      else states.set(event.stage, "started");
    } else if (event.state === "completed") {
      if (prior !== "started") errors.push(`event ${index}: stage ${event.stage} cannot complete before starting`);
      else states.set(event.stage, "terminal");
    } else {
      // Semantic degradation may honestly skip a boundary before it starts.
      if (prior === "terminal") errors.push(`event ${index}: stage ${event.stage} is already terminal`);
      else states.set(event.stage, "terminal");
    }
  }
  return { valid: errors.length === 0, errors };
}

export function validateLaunchStreamEnvelope(value: unknown): LaunchValidationResult {
  if (!isRecord(value)) return { valid: false, errors: ["stream envelope is not an object"] };
  if (value.type === "progress") return validateLaunchProgressEvent(value);
  const errors: string[] = [];
  if (value.schemaVersion !== 1) errors.push("stream envelope schemaVersion must be 1");
  if (!isPositiveInteger(value.sequence)) errors.push("stream envelope sequence must be a positive integer");
  if (value.type === "result") {
    if (!("result" in value)) errors.push("result envelope requires result");
  } else if (value.type === "error") {
    if (typeof value.code !== "string" || value.code.trim() === "") errors.push("error envelope requires opaque code");
  } else {
    errors.push("stream envelope type is invalid");
  }
  return { valid: errors.length === 0, errors };
}

export function validateLaunchStream(events: readonly unknown[]): LaunchValidationResult {
  const errors: string[] = [];
  let previousSequence = 0;
  let terminalSeen = false;
  const progressEvents: unknown[] = [];
  for (const [index, event] of events.entries()) {
    const result = validateLaunchStreamEnvelope(event);
    if (!result.valid) errors.push(...result.errors.map((error) => `event ${index}: ${error}`));
    if (!isRecord(event) || !isPositiveInteger(event.sequence)) continue;
    if (event.sequence <= previousSequence) errors.push(`event ${index}: sequence must be strictly increasing`);
    previousSequence = event.sequence;
    if (terminalSeen) errors.push(`event ${index}: event follows a terminal result or error`);
    if (event.type === "progress") progressEvents.push(event);
    if (event.type === "result" || event.type === "error") terminalSeen = true;
  }
  const progress = validateLaunchProgressEvents(progressEvents);
  errors.push(...progress.errors);
  return { valid: errors.length === 0, errors };
}

export function isRelitigationReason(value: unknown): value is RelitigationReason {
  return typeof value === "string" && (RELITIGATION_REASONS as readonly string[]).includes(value);
}

export function validateDecisionOutcomeSnapshot(value: unknown): LaunchValidationResult {
  const errors: string[] = [];
  if (!isRecord(value)) return { valid: false, errors: ["decision outcome is not an object"] };
  hasOnlyKeys(value, ["status", "startedAt", "firstDecidedAt", "currentDecidedAt"], "decision outcome", errors);
  if (value.status !== "open" && value.status !== "decided") errors.push("decision outcome status is invalid");
  for (const field of ["startedAt", "firstDecidedAt", "currentDecidedAt"] as const) {
    if (value[field] !== null && !isFiniteTimestamp(value[field])) errors.push(`decision outcome ${field} must be a timestamp or null`);
  }
  if (isFiniteTimestamp(value.startedAt) && isFiniteTimestamp(value.firstDecidedAt) && value.firstDecidedAt < value.startedAt) {
    errors.push("firstDecidedAt cannot precede startedAt");
  }
  if (isFiniteTimestamp(value.firstDecidedAt) && isFiniteTimestamp(value.currentDecidedAt) && value.currentDecidedAt < value.firstDecidedAt) {
    errors.push("currentDecidedAt cannot precede firstDecidedAt");
  }
  if (value.status === "decided" && (!isFiniteTimestamp(value.startedAt) || !isFiniteTimestamp(value.firstDecidedAt) || !isFiniteTimestamp(value.currentDecidedAt))) {
    errors.push("a decided outcome requires startedAt, firstDecidedAt, and currentDecidedAt");
  }
  return { valid: errors.length === 0, errors };
}

export function validateRiskDispositionSnapshot(value: unknown): LaunchValidationResult {
  const errors: string[] = [];
  if (!isRecord(value)) return { valid: false, errors: ["risk disposition is not an object"] };
  hasOnlyKeys(value, ["semanticNodeId", "disposition"], "risk disposition", errors);
  if (typeof value.semanticNodeId !== "string" || value.semanticNodeId.trim() === "") errors.push("risk disposition semanticNodeId is required");
  if (typeof value.disposition !== "string" || !(RISK_DISPOSITIONS as readonly string[]).includes(value.disposition)) {
    errors.push("risk disposition is invalid");
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Rejects data outside the deliberately tiny metric projection. This is a runtime privacy guard:
 * a route cannot accidentally feed engagement signals into otherwise pure metric math.
 */
export function validatePrivacySafeMetricInput(value: unknown): LaunchValidationResult {
  const errors: string[] = [];
  if (!isRecord(value)) return { valid: false, errors: ["metric input is not an object"] };
  hasOnlyKeys(value, ["outcome", "comments", "semanticNodes", "riskDispositions", "outcomeEvents"], "metric input", errors);
  const outcome = validateDecisionOutcomeSnapshot(value.outcome);
  errors.push(...outcome.errors);

  const arrays = ["comments", "semanticNodes", "riskDispositions", "outcomeEvents"] as const;
  for (const field of arrays) if (!Array.isArray(value[field])) errors.push(`metric input ${field} must be an array`);
  if (Array.isArray(value.comments)) {
    for (const [index, comment] of value.comments.entries()) {
      if (!isRecord(comment)) { errors.push(`comments[${index}] is not an object`); continue; }
      hasOnlyKeys(comment, ["feedbackType", "lifecycle"], `comments[${index}]`, errors);
      if (!["approve", "flag", "needs", "question", null].includes(comment.feedbackType as string | null)) errors.push(`comments[${index}] feedbackType is invalid`);
      if (comment.lifecycle !== "open" && comment.lifecycle !== "resolved") errors.push(`comments[${index}] lifecycle is invalid`);
    }
  }
  if (Array.isArray(value.semanticNodes)) {
    for (const [index, node] of value.semanticNodes.entries()) {
      if (!isRecord(node)) { errors.push(`semanticNodes[${index}] is not an object`); continue; }
      hasOnlyKeys(node, ["id", "kind"], `semanticNodes[${index}]`, errors);
      if (typeof node.id !== "string" || node.id === "") errors.push(`semanticNodes[${index}] id is invalid`);
      if (typeof node.kind !== "string") errors.push(`semanticNodes[${index}] kind is invalid`);
    }
  }
  if (Array.isArray(value.riskDispositions)) {
    for (const [index, risk] of value.riskDispositions.entries()) {
      const result = validateRiskDispositionSnapshot(risk);
      errors.push(...result.errors.map((error) => `riskDispositions[${index}]: ${error}`));
    }
  }
  if (Array.isArray(value.outcomeEvents)) {
    for (const [index, event] of value.outcomeEvents.entries()) {
      if (!isRecord(event)) { errors.push(`outcomeEvents[${index}] is not an object`); continue; }
      hasOnlyKeys(event, ["type", "occurredAt", "reason"], `outcomeEvents[${index}]`, errors);
      if (event.type !== "decided" && event.type !== "relitigated") errors.push(`outcomeEvents[${index}] type is invalid`);
      if (!isFiniteTimestamp(event.occurredAt)) errors.push(`outcomeEvents[${index}] occurredAt is invalid`);
      if (event.type === "relitigated" && !isRelitigationReason(event.reason)) errors.push(`outcomeEvents[${index}] relitigation reason is invalid`);
      if (event.type === "decided" && event.reason !== undefined) errors.push(`outcomeEvents[${index}] decided event cannot have a reason`);
    }
  }
  return { valid: errors.length === 0, errors };
}

/** Clearer alias for call sites validating data before deterministic metric derivation. */
export const validateDecisionOutcomeMetricInput = validatePrivacySafeMetricInput;

/** Type-level helper for server code after validation. */
export function asPrivacySafeMetricInput(value: unknown): DecisionOutcomeMetricInput | null {
  return validatePrivacySafeMetricInput(value).valid ? value as DecisionOutcomeMetricInput : null;
}

export function asConversionResultSummary(value: unknown): ConversionResultSummary | null {
  return validateConversionResultSummary(value).valid ? value as ConversionResultSummary : null;
}

export function asConversionFindingCounts(value: unknown): ConversionFindingCounts | null {
  return validateConversionFindingCounts(value).valid ? value as ConversionFindingCounts : null;
}

/** Type-level helper for stream parsers after validation. */
export function asLaunchStreamEnvelope<Result = unknown>(value: unknown): LaunchStreamEnvelope<Result> | null {
  return validateLaunchStreamEnvelope(value).valid ? value as LaunchStreamEnvelope<Result> : null;
}
