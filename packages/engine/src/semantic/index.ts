/**
 * Public semantic-model API (barrel export, `./semantic`).
 *
 * Consumers import from here; internal module structure is an implementation detail.
 */

export type {
  SemanticNodeId,
  SemanticNodeKind,
  SourceStatus,
  SourceRef,
  SemanticRelationships,
  SemanticNodeBase,
  DecisionNode,
  ClaimNode,
  EvidenceNode,
  AssumptionNode,
  RiskNode,
  OptionNode,
  TradeoffNode,
  ActionNode,
  QuestionNode,
  StakeholderNode,
  SemanticNode,
  SemanticArtifact,
} from "./types";

/** @deprecated Import `AgentBrief` from `@rooms/engine` in new code. */
export type { AgentBrief } from "../agent/types";

export type { SchemaResult } from "./schema";
export { validateSemanticArtifact } from "./schema";

export type { SourceTraceResult } from "./sourceTrace";
export { resolveSourceRefs, validateSourceTrace } from "./sourceTrace";

export type {
  RawExtraction,
  RawExtractionNode,
  SemanticPipelineOpts,
  SemanticPipelineResult,
} from "./extract";
export {
  EXTRACT_PROMPT_VERSION,
  ExtractionError,
  SemanticExtractionBoundaryError,
  artifactIdFor,
  buildExtractionPrompt,
  extractSemantic,
  parseRawExtraction,
  rawToArtifact,
  runSemanticPipeline,
} from "./extract";
export type { SemanticExtractionStage } from "./extract";

export { clearMockFixtures, heuristicExtract, mockExtract, registerMockFixture } from "./mock";

export type { SemanticCriterion, SemanticCriterionId, SemanticJudgeVerdict } from "./rubric";
export {
  SEMANTIC_CRITERIA,
  SEMANTIC_RUBRIC_VERSION,
  SEMANTIC_THRESHOLDS,
  buildSemanticJudgePrompt,
} from "./rubric";
