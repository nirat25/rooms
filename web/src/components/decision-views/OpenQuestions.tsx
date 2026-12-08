"use client";

/**
 * OpenQuestions (VISUI-007) — list of open questions, each with a small
 * source chip (first sourceRef quote, truncated ~80 chars, full quote in the
 * title attribute). No outer card surface: this renders
 * INLINE inside DecisionBrief (it has no node of its own).
 */

import type { OpenQuestionsBlock } from "@rooms/engine/visual";
import { EmptyState, pickNodes, SourceChip, type SemanticNodeMap } from "./shared";

export interface OpenQuestionsProps {
  block: OpenQuestionsBlock;
  nodes: SemanticNodeMap;
}

export default function OpenQuestions({ block, nodes }: OpenQuestionsProps) {
  const questions = pickNodes(block.questionIds, nodes, "question");

  if (!questions.length) {
    return <EmptyState text="No open questions." />;
  }

  return (
    <div className="dv-open-questions" data-visual-block-id={block.id}>
      <p className="dv-label">{block.title}</p>
      <ul className="dv-list">
        {questions.map((q) => (
          <li key={q.id} className="dv-question-row" data-semantic-node-id={q.id}>
            <span className="dv-question-text">{q.title}</span>
            <SourceChip sourceRefs={q.sourceRefs} />
          </li>
        ))}
      </ul>
    </div>
  );
}
