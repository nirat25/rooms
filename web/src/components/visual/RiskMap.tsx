"use client";

/**
 * RiskMap (VISUI-005) — NO xyflow (architecture brief C2: a graph reads busy
 * for this; a likelihood x impact matrix is more legible for executives).
 * A 3x3 CSS grid; risks missing EITHER field land in a separate "Unscored"
 * strip rather than being guessed onto the grid. Assumptions listed below as
 * their own quiet section.
 */

import type { RiskMapBlock } from "htmlcollab-app/visual";
import { EmptyState, pickNodes, nodeDisplayTitle, type SemanticNodeMap } from "./shared";

type Level = "low" | "medium" | "high";
const LEVELS: Level[] = ["low", "medium", "high"];

export interface RiskMapProps {
  block: RiskMapBlock;
  nodes: SemanticNodeMap;
}

export default function RiskMap({ block, nodes }: RiskMapProps) {
  const risks = pickNodes(block.riskIds, nodes, "risk");
  const assumptions = pickNodes(block.assumptionIds, nodes, "assumption");

  if (!risks.length && !assumptions.length) {
    return (
      <div className="dr-card" data-visual-block-id={block.id}>
        <h3 className="dr-heading">{block.title}</h3>
        <EmptyState text="No risks captured." />
      </div>
    );
  }

  const scored = risks.filter((r) => r.likelihood && r.impact);
  const unscored = risks.filter((r) => !r.likelihood || !r.impact);
  const cellRisks = (likelihood: Level, impact: Level) =>
    scored.filter((r) => r.likelihood === likelihood && r.impact === impact);

  return (
    <div className="dr-card" data-visual-block-id={block.id}>
      <h3 className="dr-heading">{block.title}</h3>

      <div className="dr-riskgrid" role="table" aria-label="Risk matrix by likelihood and impact">
        {/* CSS Grid needs row wrappers to be display: contents. Their table
         * roles remain in the accessibility tree, so the matrix is announced
         * as a table rather than an unstructured collection of chips. */}
        <div role="rowgroup" style={{ display: "contents" }}>
          <div role="row" style={{ display: "contents" }}>
            <div className="dr-riskgrid-corner" role="presentation" />
            <div className="dr-riskgrid-axis-title dr-likelihood" role="columnheader" aria-colspan={3}>
              Likelihood
            </div>
          </div>
          <div role="row" style={{ display: "contents" }}>
            <div className="dr-riskgrid-corner" role="presentation" />
            {LEVELS.map((likelihood) => (
              <div
                key={`col-${likelihood}`}
                className="dr-riskgrid-axis-label dr-riskgrid-col"
                role="columnheader"
              >
                {likelihood}
              </div>
            ))}
          </div>
        </div>
        <div role="rowgroup" style={{ display: "contents" }}>
          {/* Rows 3-5: the visual impact title spans the rows; row headers
           * name each impact level for assistive technology. */}
          {[...LEVELS].reverse().map((impact, rowIdx) => (
            <div key={`row-${impact}`} role="row" style={{ display: "contents" }}>
              {rowIdx === 0 ? (
                <div className="dr-riskgrid-axis-title dr-impact" aria-hidden="true">
                  Impact
                </div>
              ) : null}
              <div className="dr-riskgrid-axis-label dr-riskgrid-row" role="rowheader">
                {impact}
              </div>
              {LEVELS.map((likelihood) => {
                const severity = LEVELS.indexOf(likelihood) + LEVELS.indexOf(impact);
                const risksInCell = cellRisks(likelihood, impact);
                const riskLabel = risksInCell.length
                  ? `: ${risksInCell.map(nodeDisplayTitle).join(", ")}`
                  : ": no risks";
                return (
                  <div
                    key={`${impact}-${likelihood}`}
                    className={`dr-riskgrid-cell dr-sev-${severity}`}
                    role="cell"
                    aria-label={`Impact ${impact}; likelihood ${likelihood}${riskLabel}`}
                  >
                    {risksInCell.map((risk) => (
                      <div
                        key={risk.id}
                        className="dr-risk-chip"
                        data-semantic-node-id={risk.id}
                        title={risk.summary}
                      >
                        {nodeDisplayTitle(risk)}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {unscored.length ? (
        <div className="dr-unscored">
          <p className="dr-label">Unscored</p>
          <ul className="dr-list">
            {unscored.map((r) => (
              <li key={r.id} className="dr-chip" data-semantic-node-id={r.id}>
                <span className="dr-chip-title">{nodeDisplayTitle(r)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {assumptions.length ? (
        <div className="dr-assumptions">
          <p className="dr-label">Assumptions</p>
          <ul className="dr-list">
            {assumptions.map((a) => (
              <li key={a.id} className="dr-chip" data-semantic-node-id={a.id}>
                <span className="dr-chip-title">{nodeDisplayTitle(a)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
