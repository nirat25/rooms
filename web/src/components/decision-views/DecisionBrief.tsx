"use client";

/**
 * DecisionBrief (VISUI-001) — the Brief hero: BLUF line, the decision
 * question prominent, recommended option highlighted, key risks/actions as
 * calm chips, sourceStatus as a subtle grounding badge. Degrades to a
 * thesis-only brief when the planner emitted no decision.
 *
 * Props in, nothing fetched — `nodes` is the full artifact node lookup handed
 * down by the host.
 */

import type { DecisionBriefBlock, OpenQuestionsBlock } from "@rooms/engine/visual";
import { EmptyState, nodeDisplayTitle, pickNodes, type SemanticNodeMap } from "./shared";
import OpenQuestions from "./OpenQuestions";

export interface DecisionBriefProps {
  block: DecisionBriefBlock;
  nodes: SemanticNodeMap;
  /** Artifact-level BLUF (one-sentence bottom-line-up-front). */
  bluf?: string;
  /** Fallback lede when the planner emitted no decision node. */
  thesis?: string;
  /** The Open Questions block, if the planner emitted one — rendered inline
   *  at the end (openQuestions has no node of its own;
   *  it lives inside the Brief). */
  openQuestionsBlock?: OpenQuestionsBlock;
}

const SOURCE_STATUS_LABEL: Record<string, string> = {
  explicit: "Grounded in source",
  inferred: "Inferred from source",
  missing_evidence: "No supporting evidence found",
};

export default function DecisionBrief({
  block,
  nodes,
  bluf,
  thesis,
  openQuestionsBlock,
}: DecisionBriefProps) {
  const decisionNode = block.decisionId ? nodes.get(block.decisionId) : undefined;
  const decision = decisionNode?.kind === "decision" ? decisionNode : undefined;

  const options = pickNodes(block.keyOptionIds, nodes, "option");
  const risks = pickNodes(block.keyRiskIds, nodes, "risk");
  const actions = pickNodes(block.keyActionIds, nodes, "action");

  const hasContent = Boolean(decision || bluf || thesis);
  if (!hasContent) {
    return <EmptyState text="No decision brief available." />;
  }

  const recommendedOptionId = decision?.recommendedOptionId;
  const groundingLabel = decision ? SOURCE_STATUS_LABEL[decision.sourceStatus] : undefined;

  return (
    <div className="dv-brief" data-visual-block-id={block.id}>
      <h3 className="dv-heading">{block.title}</h3>

      {bluf ? <p className="dv-brief-bluf">{bluf}</p> : null}

      {decision ? (
        <div className="dv-brief-decision" data-semantic-node-id={decision.id}>
          <p className="dv-eyebrow">Decision</p>
          <p className="dv-brief-question">{decision.question}</p>
          {groundingLabel ? <span className="dv-grounding-badge">{groundingLabel}</span> : null}
        </div>
      ) : thesis ? (
        <p className="dv-brief-thesis">{thesis}</p>
      ) : null}

      {options.length ? (
        <div className="dv-brief-section">
          <p className="dv-label">Options</p>
          <ul className="dv-chip-row">
            {options.map((o) => (
              <li
                key={o.id}
                className={
                  o.id === recommendedOptionId ? "dv-chip dv-chip-recommended" : "dv-chip"
                }
                data-semantic-node-id={o.id}
              >
                {o.id === recommendedOptionId ? (
                  <span className="dv-tag-recommended">Recommended</span>
                ) : null}
                <span className="dv-chip-title">{nodeDisplayTitle(o)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {risks.length ? (
        <div className="dv-brief-section">
          <p className="dv-label">Key risks</p>
          <ul className="dv-chip-row">
            {risks.map((r) => (
              <li key={r.id} className="dv-chip dv-chip-risk" data-semantic-node-id={r.id}>
                <span className="dv-chip-title">{nodeDisplayTitle(r)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {actions.length ? (
        <div className="dv-brief-section">
          <p className="dv-label">Key actions</p>
          <ul className="dv-chip-row">
            {actions.map((a) => (
              <li key={a.id} className="dv-chip" data-semantic-node-id={a.id}>
                <span className="dv-chip-title">{a.title}</span>
                {a.owner ? <span className="dv-chip-meta"> — {a.owner}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {openQuestionsBlock ? (
        <div className="dv-brief-questions">
          <OpenQuestions block={openQuestionsBlock} nodes={nodes} />
        </div>
      ) : null}
    </div>
  );
}
