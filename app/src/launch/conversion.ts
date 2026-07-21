import { validateSemanticArtifact } from "../semantic/schema.js";
import type { SemanticArtifact, SemanticNodeKind } from "../semantic/types.js";
import type { ConversionFindingCounts, ConversionResultSummary } from "./types.js";

const LEGACY_SEMANTIC_WARNING =
  "Semantic extraction was unavailable. Create a legacy review document instead.";

const COUNTED_KINDS = {
  decisions: "decision",
  risks: "risk",
  tradeoffs: "tradeoff",
  actions: "action",
} as const satisfies Record<keyof ConversionFindingCounts, SemanticNodeKind>;

const FINDING_LABELS: Record<keyof ConversionFindingCounts, string> = {
  decisions: "decision",
  risks: "risk",
  tradeoffs: "tradeoff",
  actions: "action",
};

function safeWarnings(warnings: readonly string[]): readonly string[] {
  return warnings.filter((warning): warning is string => typeof warning === "string" && warning.trim() !== "");
}

function countFindings(artifact: SemanticArtifact): ConversionFindingCounts {
  const counts: ConversionFindingCounts = { decisions: 0, risks: 0, tradeoffs: 0, actions: 0 };

  for (const node of artifact.nodes) {
    for (const [key, kind] of Object.entries(COUNTED_KINDS) as Array<
      [keyof ConversionFindingCounts, SemanticNodeKind]
    >) {
      if (node.kind === kind) counts[key] += 1;
    }
  }

  return counts;
}

/** Deterministic display copy for the result checkpoint; callers never pluralize with model prose. */
export function formatConversionFindingCount(
  kind: keyof ConversionFindingCounts,
  count: number,
): string {
  const label = FINDING_LABELS[kind];
  return `${count} ${label}${count === 1 ? "" : "s"}`;
}

/**
 * Derives the result checkpoint from already-validated semantic output. It is total so callers
 * can deliberately degrade to legacy without inventing empty semantic findings.
 */
export function summarizeConversionResult(
  artifact: SemanticArtifact | unknown | null | undefined,
  fallbackTitle: string,
  warnings: readonly string[] = [],
): ConversionResultSummary {
  const safeFallbackTitle = fallbackTitle.trim() || "Legacy review document";
  const artifactValidation = validateSemanticArtifact(artifact);

  if (!artifactValidation.valid) {
    return {
      schemaVersion: 1,
      generatedTitle: safeFallbackTitle,
      roomKind: "legacy",
      warnings: [LEGACY_SEMANTIC_WARNING, ...safeWarnings(warnings)],
    };
  }

  const semanticArtifact = artifact as SemanticArtifact;
  const summary = semanticArtifact.bluf.trim() || semanticArtifact.thesis.trim();
  return {
    schemaVersion: 1,
    artifactId: semanticArtifact.id,
    generatedTitle: semanticArtifact.title || safeFallbackTitle,
    ...(summary ? { oneSentenceSummary: summary } : {}),
    counts: countFindings(semanticArtifact),
    roomKind: "decision_room",
    warnings: safeWarnings(warnings),
  };
}
