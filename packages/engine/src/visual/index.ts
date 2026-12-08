/**
 * Public visual-planning API (barrel export, `./visual`).
 */

export type {
  VisualBlockKind,
  VisualBlockBase,
  DecisionBriefBlock,
  GraphEdge,
  MindMapBlock,
  ArgumentMapBlock,
  TradeoffCell,
  TradeoffMatrixBlock,
  RiskMapBlock,
  TimelineBlock,
  ActionChecklistBlock,
  OpenQuestionsBlock,
  VisualBlock,
  VisualPlan,
} from "./types";

export { BLOCK_TITLES, planVisuals } from "./plan";

export type { VisualPlanResult } from "./validate";
export { validateVisualPlan } from "./validate";

export type {
  ProjectArtifactOptions,
  TipTapVisualBlockNode,
  TipTapVisualDoc,
  VisualTipTapNodeName,
} from "./project";
export {
  SOURCE_EXCERPT_BLOCK_ID,
  VISUAL_TIPTAP_NODE_NAMES,
  projectArtifact,
} from "./project";
