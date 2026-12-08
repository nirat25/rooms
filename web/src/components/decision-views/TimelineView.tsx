"use client";

/**
 * TimelineView (VISUI-006) — vertical spine over the planner's pre-ordered
 * `actionIds` (already sorted by order then due; ties keep extraction order —
 * this component does not re-sort). Each entry: title, owner, due.
 */

import type { TimelineBlock } from "@rooms/engine/visual";
import { EmptyState, pickNodes, type SemanticNodeMap } from "./shared";

export interface TimelineViewProps {
  block: TimelineBlock;
  nodes: SemanticNodeMap;
}

export default function TimelineView({ block, nodes }: TimelineViewProps) {
  const actions = pickNodes(block.actionIds, nodes, "action");

  if (!actions.length) {
    return (
      <div className="dv-card" data-visual-block-id={block.id}>
        <h3 className="dv-heading">{block.title}</h3>
        <EmptyState text="No timeline actions." />
      </div>
    );
  }

  return (
    <div className="dv-card" data-visual-block-id={block.id}>
      <h3 className="dv-heading">{block.title}</h3>
      <ol className="dv-timeline">
        {actions.map((a) => (
          <li key={a.id} className="dv-timeline-item" data-semantic-node-id={a.id}>
            <span className="dv-timeline-dot" aria-hidden="true" />
            <div className="dv-timeline-body">
              <p className="dv-timeline-title">{a.title}</p>
              <p className="dv-timeline-meta">
                {a.owner ? <span>{a.owner}</span> : null}
                {a.owner && a.due ? " · " : null}
                {a.due ? <span>{a.due}</span> : null}
                {!a.owner && !a.due ? <span>No owner or due date</span> : null}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
