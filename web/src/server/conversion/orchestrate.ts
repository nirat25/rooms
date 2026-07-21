import { convertIR } from "htmlcollab-app/convert";
import {
  ingestDocxFromBuffer,
  ingestGDocHtml,
  ingestRawHtml,
  type TipTapDoc,
} from "htmlcollab-app/ingest";
import {
  extractSemantic,
  mockExtract,
  type SemanticArtifact,
} from "htmlcollab-app/semantic";
import {
  summarizeConversionResult,
  type ConversionResultSummary,
  type LaunchConversionStage,
  type LaunchProgressState,
  type LaunchStreamEnvelope,
} from "htmlcollab-app/launch";
import { planVisuals, type VisualPlan } from "htmlcollab-app/visual";

export type ConversionSource =
  | { kind: "docx"; buffer: Buffer; fileName: string }
  | { kind: "gdoc-html"; html: string; fileName: string }
  | { kind: "raw-html"; html: string; fileName: string };

export interface ConvertResponse {
  success: true;
  fileName: string;
  html: string;
  warnings: readonly string[];
  result: ConversionResultSummary;
  semanticArtifact?: SemanticArtifact;
  visualPlan?: VisualPlan;
}

export interface ConversionOperations {
  ingest(source: ConversionSource): Promise<TipTapDoc>;
  convert(ir: TipTapDoc, signal?: AbortSignal): Promise<{ html: string; warnings: readonly string[] }>;
  semantic(ir: TipTapDoc, options?: { mock: boolean; signal?: AbortSignal }): Promise<SemanticArtifact>;
  plan(artifact: SemanticArtifact): VisualPlan;
}

export interface OrchestrateConversionOptions {
  source: ConversionSource;
  /** MOCK_AI uses the same truthful stages, but a deterministic local renderer/extractor. */
  mock?: boolean;
  signal?: AbortSignal;
  onEvent?: (event: LaunchStreamEnvelope<ConvertResponse>) => void;
  operations?: Partial<ConversionOperations>;
}

type EmittedConversionEvent =
  | { type: "progress"; stage: LaunchConversionStage; state: LaunchProgressState }
  | { type: "result"; result: ConvertResponse }
  | { type: "error"; code: string };

export class ConversionAbortedError extends Error {
  constructor() {
    super("conversion cancelled");
    this.name = "ConversionAbortedError";
  }
}

export class ConversionInputError extends Error {
  constructor() {
    super("conversion input failed");
    this.name = "ConversionInputError";
  }
}

function assertNotAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new ConversionAbortedError();
}

async function ingest(source: ConversionSource): Promise<TipTapDoc> {
  switch (source.kind) {
    case "docx":
      return ingestDocxFromBuffer(source.buffer, source.fileName);
    case "gdoc-html":
      return ingestGDocHtml(source.html, source.fileName);
    case "raw-html":
      return ingestRawHtml(source.html, source.fileName);
  }
}

async function convert(ir: TipTapDoc, signal?: AbortSignal): Promise<{ html: string; warnings: readonly string[] }> {
  const converted = await convertIR(ir, undefined, signal);
  return { html: converted.html, warnings: converted.disclosure.warnings ?? [] };
}

const productionOperations: ConversionOperations = {
  ingest,
  convert,
  semantic: async (ir, options) => options?.mock ? mockExtract(ir) : extractSemantic(ir, options?.signal),
  plan: planVisuals,
};

export interface TradeoffMappingInspection {
  options: number;
  tradeoffs: number;
  relationships: number;
}

/** Pure inspection of option/tradeoff nodes and every relationship touching one of them. */
export function inspectTradeoffMappings(artifact: SemanticArtifact): TradeoffMappingInspection {
  const mappedIds = new Set(artifact.nodes.filter((node) => node.kind === "option" || node.kind === "tradeoff").map((node) => node.id));
  let relationships = 0;
  for (const node of artifact.nodes) {
    for (const targets of Object.values(node.relationships ?? {}) as string[][]) {
      relationships += targets.filter((target) => mappedIds.has(node.id) || mappedIds.has(target)).length;
    }
  }
  return {
    options: artifact.nodes.filter((node) => node.kind === "option").length,
    tradeoffs: artifact.nodes.filter((node) => node.kind === "tradeoff").length,
    relationships,
  };
}

function inspectRisks(artifact: SemanticArtifact): number {
  return artifact.nodes.filter((node) => node.kind === "risk").length;
}

/**
 * One pre-persistence conversion boundary for both JSON and NDJSON callers.
 * A callback observes only actual completed/skipped work; it never schedules UI-like timers.
 */
export async function orchestrateConversion(options: OrchestrateConversionOptions): Promise<ConvertResponse> {
  const operations = { ...productionOperations, ...options.operations };
  const { source, signal } = options;
  let sequence = 0;
  const emit = (event: EmittedConversionEvent) => {
    options.onEvent?.({ schemaVersion: 1, sequence: ++sequence, ...event } as LaunchStreamEnvelope<ConvertResponse>);
  };
  const stage = (name: LaunchConversionStage, state: "started" | "completed" | "skipped") =>
    emit({ type: "progress", stage: name, state });

  assertNotAborted(signal);
  stage("reading_strategy_memo", "started");
  let ir: TipTapDoc;
  try {
    ir = await operations.ingest(source);
  } catch (error) {
    if (error instanceof ConversionAbortedError || signal?.aborted) throw new ConversionAbortedError();
    throw new ConversionInputError();
  }
  assertNotAborted(signal);
  stage("reading_strategy_memo", "completed");

  stage("extracting_decisions", "started");
  let semanticArtifact: SemanticArtifact | undefined;
  let visualPlan: VisualPlan | undefined;
  try {
    semanticArtifact = await operations.semantic(ir, { mock: options.mock === true, signal });
    assertNotAborted(signal);
    stage("extracting_decisions", "completed");
  } catch (error) {
    if (error instanceof ConversionAbortedError || signal?.aborted) throw new ConversionAbortedError();
    // Do not leak provider/parser messages to clients; a semantic failure is an expected degradation.
    stage("extracting_decisions", "skipped");
  }

  if (semanticArtifact) {
    stage("mapping_tradeoffs", "started");
    inspectTradeoffMappings(semanticArtifact);
    assertNotAborted(signal);
    stage("mapping_tradeoffs", "completed");

    stage("finding_risks", "started");
    inspectRisks(semanticArtifact);
    // Count now, at the actual risk-inspection boundary. The final checkpoint below
    // repeats the same pure derivation only to attach final conversion warnings.
    summarizeConversionResult(semanticArtifact, source.fileName);
    assertNotAborted(signal);
    stage("finding_risks", "completed");
  } else {
    stage("mapping_tradeoffs", "skipped");
    stage("finding_risks", "skipped");
  }

  stage("building_visual_decision_room", "started");
  let converted: { html: string; warnings: readonly string[] };
  try {
    if (semanticArtifact) visualPlan = operations.plan(semanticArtifact);
    assertNotAborted(signal);
    if (options.mock) {
      const rawHtml = source.kind === "docx" ? source.buffer.toString("utf-8") : source.html;
      converted = {
        html: `<div id="mock-ai-refinement">${rawHtml}</div>`,
        warnings: ["Simulated AI conversion warnings"],
      };
    } else {
      converted = await operations.convert(ir, signal);
    }
  } catch (error) {
    if (error instanceof ConversionAbortedError || signal?.aborted) throw new ConversionAbortedError();
    // HTML conversion is all-or-nothing: the caller gets no partial document.
    throw error;
  }
  assertNotAborted(signal);
  stage("building_visual_decision_room", "completed");

  const result = semanticArtifact
    ? summarizeConversionResult(semanticArtifact, source.fileName, converted.warnings)
    : summarizeConversionResult(undefined, source.fileName, converted.warnings);
  const warnings = result.warnings;
  const response: ConvertResponse = {
    success: true,
    fileName: source.fileName,
    html: converted.html,
    warnings,
    result,
    ...(semanticArtifact ? { semanticArtifact } : {}),
    ...(visualPlan ? { visualPlan } : {}),
  };
  emit({ type: "result", result: response });
  return response;
}

export function conversionErrorCode(error: unknown): "conversion_cancelled" | "conversion_failed" {
  return error instanceof ConversionAbortedError ? "conversion_cancelled" : "conversion_failed";
}
