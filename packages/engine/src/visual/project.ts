/**
 * TipTap projection: pure JSON, no
 * ProseMirror/TipTap imports. Lives in the engine (not web) so round-trip tests run
 * key-free in the engine test suite.
 *
 * Design decision: attrs hold IDS ONLY (`blockId`, `blockKind`, `primaryNodeId`).
 * React NodeViews look the full block/node data up from SemanticArtifactContext
 * by id. This keeps the ProseMirror doc tiny, makes serialization losslessly
 * round-trippable, and prevents projection drift.
 *
 * `VISUAL_TIPTAP_NODE_NAMES` is the single source of custom node names —
 * consumers import it, so the projection and any editor cannot diverge.
 */

import type { SemanticArtifact } from "../semantic/types";
import type { VisualBlock, VisualBlockKind, VisualPlan } from "./types";

/** VisualBlock kind → TipTap custom node name (name map).
 *  `openQuestions` has NO TipTap node — it renders inline in the Brief/Actions
 *  region (keeps the custom node count at the 8 the plan named). */
export const VISUAL_TIPTAP_NODE_NAMES = {
  decisionBrief: "decisionBriefBlock",
  mindMap: "mindMapBlock",
  argumentMap: "argumentMapBlock",
  tradeoffMatrix: "tradeoffMatrixBlock",
  riskMap: "riskMapBlock",
  timeline: "timelineBlock",
  actionChecklist: "actionChecklistBlock",
  sourceExcerpt: "sourceExcerptBlock",
} as const;

export type VisualTipTapNodeName =
  (typeof VISUAL_TIPTAP_NODE_NAMES)[keyof typeof VISUAL_TIPTAP_NODE_NAMES];

export interface TipTapVisualBlockNode {
  type: VisualTipTapNodeName;
  attrs: {
    blockId: string;
    blockKind: VisualBlockKind | "sourceExcerpt";
    /** The block's anchor node (decision id, mind-map root, …) or null. */
    primaryNodeId: string | null;
  };
}

export interface TipTapVisualDoc {
  type: "doc";
  content: TipTapVisualBlockNode[];
}

/** The one block kind projected without a plan entry: the Source tab's excerpt
 *  view. One node per artifact in v1, anchored on the primary decision. */
export const SOURCE_EXCERPT_BLOCK_ID = "vb_sourceExcerpt";

function primaryNodeIdFor(block: VisualBlock): string | null {
  switch (block.kind) {
    case "decisionBrief":  return block.decisionId ?? null;
    case "mindMap":        return block.rootId;
    case "argumentMap":    return block.claimIds[0] ?? null;
    case "tradeoffMatrix": return block.optionIds[0] ?? null;
    case "riskMap":        return block.riskIds[0] ?? null;
    case "timeline":       return block.actionIds[0] ?? null;
    case "actionChecklist": return block.actionIds[0] ?? null;
    case "openQuestions":  return block.questionIds[0] ?? null;
  }
}

export interface ProjectArtifactOptions {
  /** Append the trailing sourceExcerptBlock (default true). Phase 6 per-tab
   *  views pass false — the Source tab renders the legacy HTML surface, so a
   *  trailing excerpt card on every other tab would be noise. */
  includeSourceExcerpt?: boolean;
}

/**
 * Project artifact + plan into the page TipTap document (plain JSON).
 * Deterministic; one custom node per plan block in plan order (openQuestions
 * skipped — rendered inline), plus one trailing sourceExcerptBlock unless
 * `includeSourceExcerpt` is false.
 */
export function projectArtifact(
  artifact: SemanticArtifact,
  plan: VisualPlan,
  options: ProjectArtifactOptions = {}
): TipTapVisualDoc {
  const { includeSourceExcerpt = true } = options;
  const content: TipTapVisualBlockNode[] = [];

  for (const block of plan.blocks) {
    if (block.kind === "openQuestions") continue; // inline in Brief/Actions, no node
    content.push({
      type: VISUAL_TIPTAP_NODE_NAMES[block.kind],
      attrs: {
        blockId: block.id,
        blockKind: block.kind,
        primaryNodeId: primaryNodeIdFor(block),
      },
    });
  }

  if (includeSourceExcerpt) {
    content.push({
      type: VISUAL_TIPTAP_NODE_NAMES.sourceExcerpt,
      attrs: {
        blockId: SOURCE_EXCERPT_BLOCK_ID,
        blockKind: "sourceExcerpt",
        primaryNodeId: artifact.primaryDecisionId ?? null,
      },
    });
  }

  return { type: "doc", content };
}
