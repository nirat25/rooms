import type { DecisionOutcomeStatus, RiskDisposition } from "htmlcollab-app/launch";

/** Display-only helpers for the Phase-10 per-room panel. They never derive activity signals. */
export function formatOutcomeDuration(durationMs: number | null): string {
  if (durationMs === null || durationMs < 0 || !Number.isFinite(durationMs)) return "No decision recorded";
  const totalMinutes = Math.floor(durationMs / 60_000);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function outcomeStatusLabel(status: DecisionOutcomeStatus | null): string {
  if (status === "decided") return "Decided";
  if (status === "open") return "Open";
  return "Not yet Live";
}

export function currentRiskDisposition(
  semanticNodeId: string,
  dispositions: readonly { semanticNodeId: string; disposition: RiskDisposition }[],
): RiskDisposition {
  return dispositions.find((item) => item.semanticNodeId === semanticNodeId)?.disposition ?? "open";
}

export function markDecidedControl(activeVersionIsLive: boolean, startedAt: number | null): {
  disabled: boolean;
  title?: string;
} {
  if (!activeVersionIsLive) {
    return {
      disabled: true,
      title: "The active version is Draft. Publish it before marking this decision Decided.",
    };
  }
  if (startedAt === null) {
    return {
      disabled: true,
      title: "The active Live version is still initializing. Refresh and try again.",
    };
  }
  return { disabled: false };
}
