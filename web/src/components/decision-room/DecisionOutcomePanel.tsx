"use client";

import React from "react";
import { CheckCircle2, ChevronDown, CircleDot, ShieldAlert } from "lucide-react";
import {
  calculateDecisionOutcomeMetrics,
  type DecisionOutcomeEvent,
  type DecisionOutcomeSnapshot,
  type RelitigationReason,
  type RiskDisposition,
  type RiskDispositionSnapshot,
} from "htmlcollab-app/launch";
import type { Comment } from "htmlcollab-app/collab";
import type { SemanticArtifact } from "htmlcollab-app/semantic";
import {
  currentRiskDisposition,
  formatOutcomeDuration,
  markDecidedControl,
  outcomeStatusLabel,
} from "./decisionOutcome";
import "@/app/decision-room.css";

export interface RoomOutcomeResponse {
  outcome: DecisionOutcomeSnapshot | null;
  outcomeEvents: readonly DecisionOutcomeEvent[];
  riskDispositions: readonly RiskDispositionSnapshot[];
  revision: number;
}

interface DecisionOutcomePanelProps {
  documentId: string;
  roomRevision: number | null;
  artifact: SemanticArtifact;
  comments: readonly Comment[];
  canManageOutcome: boolean;
  /** Derived from the canonical active version, never inferred from prior Live history. */
  activeVersionIsLive: boolean;
  canManageRiskDisposition: boolean;
  onCommand: (command: string, input: Record<string, unknown>) => Promise<unknown>;
}

const RELITIGATION_OPTIONS: readonly { value: RelitigationReason; label: string }[] = [
  { value: "new_evidence", label: "New evidence" },
  { value: "assumption_failed", label: "Assumption failed" },
  { value: "execution_change", label: "Execution change" },
  { value: "stakeholder_disagreement", label: "Stakeholder disagreement" },
  { value: "other", label: "Other" },
];

const DEFAULT_OUTCOME: DecisionOutcomeSnapshot = {
  status: "open",
  startedAt: null,
  firstDecidedAt: null,
  currentDecidedAt: null,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isOutcome(value: unknown): value is DecisionOutcomeSnapshot {
  return isRecord(value)
    && (value.status === "open" || value.status === "decided")
    && ["startedAt", "firstDecidedAt", "currentDecidedAt"].every((key) => value[key] === null || typeof value[key] === "number");
}

function isOutcomeEvent(value: unknown): value is DecisionOutcomeEvent {
  return isRecord(value)
    && (value.type === "decided" || value.type === "relitigated")
    && typeof value.occurredAt === "number";
}

function isRiskDisposition(value: unknown): value is RiskDispositionSnapshot {
  return isRecord(value)
    && typeof value.semanticNodeId === "string"
    && (value.disposition === "open" || value.disposition === "mitigated" || value.disposition === "accepted");
}

function parseOutcomeResponse(value: unknown): RoomOutcomeResponse | null {
  if (!isRecord(value) || typeof value.revision !== "number" || !Array.isArray(value.outcomeEvents) || !Array.isArray(value.riskDispositions)) return null;
  if (value.outcome !== null && !isOutcome(value.outcome)) return null;
  if (!value.outcomeEvents.every(isOutcomeEvent) || !value.riskDispositions.every(isRiskDisposition)) return null;
  return {
    outcome: value.outcome,
    outcomeEvents: value.outcomeEvents,
    riskDispositions: value.riskDispositions,
    revision: value.revision,
  };
}

/**
 * Direct-member-only UI for explicit decision outcomes. It receives no reader-activity signal;
 * all counts are derived from canonical comments, semantic risks, and outcome commands.
 */
export default function DecisionOutcomePanel({
  documentId,
  roomRevision,
  artifact,
  comments,
  canManageOutcome,
  activeVersionIsLive,
  canManageRiskDisposition,
  onCommand,
}: DecisionOutcomePanelProps) {
  const [snapshot, setSnapshot] = React.useState<RoomOutcomeResponse | null>(null);
  const [expanded, setExpanded] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const [pendingCommand, setPendingCommand] = React.useState<string | null>(null);
  const [relitigationReason, setRelitigationReason] = React.useState<RelitigationReason | "">("");
  const statusRef = React.useRef<HTMLParagraphElement>(null);

  const load = React.useCallback(async () => {
    if (!documentId) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/collab/outcomes?documentId=${encodeURIComponent(documentId)}`, {
        headers: { Accept: "application/json" },
      });
      const payload: unknown = await response.json().catch(() => null);
      const next = response.ok ? parseOutcomeResponse(payload) : null;
      if (!next) {
        setSnapshot(null);
        setError(response.status === 401 || response.status === 403
          ? "This decision outcome is no longer available."
          : "Unable to load the decision outcome. Try again.");
        return;
      }
      setSnapshot(next);
      setError("");
    } catch {
      setSnapshot(null);
      setError("Unable to load the decision outcome. Try again.");
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  React.useEffect(() => {
    void load();
  }, [load, roomRevision]);

  const metrics = React.useMemo(() => calculateDecisionOutcomeMetrics({
    outcome: snapshot?.outcome ?? DEFAULT_OUTCOME,
    comments,
    semanticNodes: artifact.nodes,
    riskDispositions: snapshot?.riskDispositions ?? [],
    outcomeEvents: snapshot?.outcomeEvents ?? [],
  }), [artifact.nodes, comments, snapshot]);
  const risks = React.useMemo(() => artifact.nodes.filter((node) => node.kind === "risk"), [artifact.nodes]);
  const outcome = snapshot?.outcome;
  const markDecided = markDecidedControl(activeVersionIsLive, outcome?.startedAt ?? null);

  const runCommand = async (command: string, input: Record<string, unknown> = {}) => {
    if (roomRevision === null) {
      setError("This room is still loading. Try again shortly.");
      return;
    }
    setPendingCommand(command);
    setError("");
    try {
      const result = await onCommand(command, input);
      await load(); // Includes a 409 refresh initiated by the shared command path.
      if (result === null) {
        setError("This room changed or the action could not be saved. It was refreshed; please retry.");
        return;
      }
      statusRef.current?.focus();
    } finally {
      setPendingCommand(null);
    }
  };

  const handleRelitigate = async () => {
    if (!relitigationReason) {
      setError("Choose a relitigation reason before reopening this decision.");
      return;
    }
    await runCommand("markDecisionRelitigated", { reason: relitigationReason });
    setRelitigationReason("");
  };

  const summary = snapshot
    ? `${metrics.blockersOpen} open ${metrics.blockersOpen === 1 ? "blocker" : "blockers"} · ${metrics.unresolvedRisks}/${metrics.totalRisks} risks unresolved`
    : null;

  return (
    <section className="dr-outcome-panel" aria-labelledby="decision-outcome-heading" data-testid="decision-outcome-panel">
      <button
        type="button"
        className="dr-outcome-summary-bar"
        aria-expanded={expanded}
        aria-controls="decision-outcome-detail"
        data-testid="decision-outcome-toggle"
        onClick={() => setExpanded((value) => !value)}
      >
        <div className="dr-outcome-summary-left">
          <p className="dr-label">Lifecycle</p>
          <h3 id="decision-outcome-heading" className="dr-outcome-heading">Decision outcome</h3>
        </div>
        <div className="dr-outcome-summary-right">
          {!expanded && summary ? <span className="dr-outcome-summary-metrics">{summary}</span> : null}
          <span
            ref={statusRef}
            tabIndex={-1}
            className={`dr-outcome-status dr-outcome-status-${outcome?.status ?? "not-started"}`}
          >
            {outcome?.status === "decided" ? <CheckCircle2 size={14} aria-hidden="true" /> : <CircleDot size={14} aria-hidden="true" />}
            {outcomeStatusLabel(outcome?.status ?? null)}
          </span>
          <ChevronDown size={16} aria-hidden="true" className={`dr-outcome-chevron ${expanded ? "dr-outcome-chevron-open" : ""}`} />
        </div>
      </button>

      {error ? <div className="dr-outcome-error" role="alert"><span>{error}</span><button type="button" onClick={() => void load()}>Retry</button></div> : null}

      {expanded ? <div id="decision-outcome-detail">
      {loading && !snapshot ? <p className="dr-outcome-message" aria-live="polite">Loading decision outcome…</p> : null}

      {snapshot ? <>
        <p className="dr-outcome-context">
          {outcome?.startedAt === null || !outcome
            ? "Time to decision begins when the first version is published Live."
            : "Only an owner records this room’s decision lifecycle."}
        </p>

        <dl className="dr-outcome-metrics" aria-label="Decision outcome metrics">
          <div><dt>Time to decision</dt><dd>{formatOutcomeDuration(metrics.timeToDecisionMs)}</dd></div>
          <div><dt>Blockers</dt><dd>{metrics.blockersOpen} open · {metrics.blockersResolved} resolved</dd></div>
          <div><dt>Risks</dt><dd>{metrics.unresolvedRisks} unresolved of {metrics.totalRisks}</dd></div>
          <div><dt>Relitigations</dt><dd>{metrics.relitigationCount === 0 ? "None" : metrics.relitigationCount}</dd></div>
        </dl>
        <p className="dr-outcome-baseline">No baseline yet</p>

        {canManageOutcome ? <div className="dr-outcome-actions" aria-label="Owner decision outcome controls">
          {outcome?.status === "decided" ? <>
            <label className="dr-outcome-reason-label" htmlFor="relitigation-reason">Reason for reopening</label>
            <div className="dr-outcome-action-row">
              <select
                id="relitigation-reason"
                className="dr-select"
                value={relitigationReason}
                onChange={(event) => setRelitigationReason(event.target.value as RelitigationReason | "")}
                disabled={pendingCommand !== null}
              >
                <option value="">Choose a reason…</option>
                {RELITIGATION_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
              <button
                type="button"
                className="dr-outcome-button dr-outcome-button-secondary"
                onClick={() => void handleRelitigate()}
                disabled={!relitigationReason || pendingCommand !== null}
              >
                {pendingCommand === "markDecisionRelitigated" ? "Reopening…" : "Mark relitigated"}
              </button>
            </div>
          </> : <button
            type="button"
            className="dr-outcome-button"
            onClick={() => void runCommand("markDecisionDecided")}
            disabled={markDecided.disabled || pendingCommand !== null}
            title={markDecided.title}
          >
            {pendingCommand === "markDecisionDecided" ? "Recording…" : "Mark decided"}
          </button>}
        </div> : null}

        <div className="dr-outcome-risks" aria-labelledby="risk-dispositions-heading">
          <div className="dr-outcome-risks-heading">
            <ShieldAlert size={15} aria-hidden="true" />
            <h4 id="risk-dispositions-heading">Risk dispositions</h4>
          </div>
          {risks.length === 0 ? <p className="dr-outcome-message">No semantic risks in this decision room.</p> : <ul className="dr-outcome-risk-list">
            {risks.map((risk) => {
              const disposition = currentRiskDisposition(risk.id, snapshot?.riskDispositions ?? []);
              const controlId = `risk-disposition-${risk.id}`;
              return <li key={risk.id} className="dr-outcome-risk-row">
                <div>
                  <strong>{risk.label || risk.title}</strong>
                  <span>{risk.summary}</span>
                </div>
                {canManageRiskDisposition ? <label className="dr-outcome-risk-control" htmlFor={controlId}>
                  <span className="dr-sr-only">Disposition for {risk.label || risk.title}</span>
                  <select
                    id={controlId}
                    className="dr-select"
                    value={disposition}
                    disabled={pendingCommand === "setRiskDisposition"}
                    onChange={(event) => {
                      void runCommand("setRiskDisposition", { semanticNodeId: risk.id, disposition: event.target.value as RiskDisposition });
                    }}
                  >
                    <option value="open">Open</option>
                    <option value="mitigated">Mitigated</option>
                    <option value="accepted">Accepted</option>
                  </select>
                </label> : <span className={`dr-outcome-disposition dr-outcome-disposition-${disposition}`}>{disposition}</span>}
              </li>;
            })}
          </ul>}
        </div>
      </> : null}
      </div> : null}
    </section>
  );
}
