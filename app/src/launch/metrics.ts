import type {
  DateCohort,
  DecisionOutcomeMetricInput,
  DecisionOutcomeMetrics,
  WorkspaceRelitigationMetrics,
  WorkspaceRelitigationRoom,
} from "./types.js";

/** Pure, per-room metric calculation over a privacy-safe canonical projection. */
export function calculateDecisionOutcomeMetrics(
  input: DecisionOutcomeMetricInput,
): DecisionOutcomeMetrics {
  const { outcome } = input;
  const timeToDecisionMs =
    outcome.startedAt !== null && outcome.firstDecidedAt !== null && outcome.firstDecidedAt >= outcome.startedAt
      ? outcome.firstDecidedAt - outcome.startedAt
      : null;

  let blockersResolved = 0;
  let blockersOpen = 0;
  for (const comment of input.comments) {
    if (comment.feedbackType !== "flag") continue;
    if (comment.lifecycle === "resolved") blockersResolved += 1;
    else if (comment.lifecycle === "open") blockersOpen += 1;
  }

  const riskIds = new Set(
    input.semanticNodes.filter((node) => node.kind === "risk").map((node) => node.id),
  );
  const dispositions = new Map(input.riskDispositions.map((risk) => [risk.semanticNodeId, risk.disposition]));
  let unresolvedRisks = 0;
  for (const riskId of riskIds) {
    if ((dispositions.get(riskId) ?? "open") === "open") unresolvedRisks += 1;
  }

  const relitigationCount = input.outcomeEvents.filter((event) => event.type === "relitigated").length;
  return {
    timeToDecisionMs,
    blockersResolved,
    blockersOpen,
    unresolvedRisks,
    totalRisks: riskIds.size,
    relitigationCount,
    wasRelitigated: relitigationCount > 0,
  };
}

/**
 * Calculates a declared first-decision cohort. Callers must pre-filter rooms to direct membership;
 * this narrow input intentionally has no workspace membership or reader-activity information.
 */
export function calculateWorkspaceRelitigationMetrics(
  rooms: readonly WorkspaceRelitigationRoom[],
  cohort: DateCohort,
): WorkspaceRelitigationMetrics {
  if (cohort.endsAt <= cohort.startsAt) {
    return { roomsDecided: 0, roomsRelitigated: 0, relitigationRate: null };
  }

  const cohortRooms = rooms.filter((room) =>
    room.firstDecidedAt !== null &&
    room.firstDecidedAt >= cohort.startsAt &&
    room.firstDecidedAt < cohort.endsAt,
  );
  const roomsRelitigated = cohortRooms.filter((room) => room.relitigationCount > 0).length;
  return {
    roomsDecided: cohortRooms.length,
    roomsRelitigated,
    relitigationRate: cohortRooms.length === 0 ? null : roomsRelitigated / cohortRooms.length,
  };
}
