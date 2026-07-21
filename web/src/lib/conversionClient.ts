import type {
  ConversionResultSummary,
  LaunchConversionStage,
  LaunchProgressEvent,
  LaunchProgressState,
  LaunchStreamEnvelope,
} from "htmlcollab-app/launch";
import type { SemanticArtifact } from "htmlcollab-app/semantic";
import type { VisualPlan } from "htmlcollab-app/visual";

export interface ConvertedDocumentDraft {
  html: string;
  fileName: string;
  warnings: readonly string[];
  result: ConversionResultSummary;
  semanticArtifact?: SemanticArtifact;
  visualPlan?: VisualPlan;
}

export class ConversionClientError extends Error {
  constructor(message = "Unable to convert this document right now.") {
    super(message);
    this.name = "ConversionClientError";
  }
}

interface ConversionCallbacks {
  onProgress?: (event: LaunchProgressEvent) => void;
  /** JSON compatibility mode has no truthful intermediate boundaries. */
  onJsonFallback?: () => void;
}

function isStage(value: unknown): value is LaunchConversionStage {
  return value === "reading_strategy_memo"
    || value === "extracting_decisions"
    || value === "mapping_tradeoffs"
    || value === "finding_risks"
    || value === "building_visual_decision_room";
}

function isProgressState(value: unknown): value is LaunchProgressState {
  return value === "started" || value === "completed" || value === "skipped";
}

function isProgressEnvelope(value: unknown): value is LaunchProgressEvent {
  if (!value || typeof value !== "object") return false;
  const event = value as Record<string, unknown>;
  return event.schemaVersion === 1
    && event.type === "progress"
    && typeof event.sequence === "number"
    && isStage(event.stage)
    && isProgressState(event.state);
}

function isResultSummary(value: unknown): value is ConversionResultSummary {
  if (!value || typeof value !== "object") return false;
  const result = value as Record<string, unknown>;
  return result.schemaVersion === 1
    && typeof result.generatedTitle === "string"
    && (result.roomKind === "decision_room" || result.roomKind === "legacy")
    && Array.isArray(result.warnings);
}

function isDraft(value: unknown): value is ConvertedDocumentDraft {
  if (!value || typeof value !== "object") return false;
  const draft = value as Record<string, unknown>;
  return draft.success === true
    && typeof draft.html === "string"
    && typeof draft.fileName === "string"
    && Array.isArray(draft.warnings)
    && isResultSummary(draft.result);
}

function parseEnvelope(value: unknown): LaunchStreamEnvelope<ConvertedDocumentDraft> | null {
  if (!value || typeof value !== "object") return null;
  const event = value as Record<string, unknown>;
  if (isProgressEnvelope(event)) return event;
  if (event.schemaVersion !== 1 || typeof event.sequence !== "number") return null;
  if (event.type === "result" && isDraft(event.result)) return event as unknown as LaunchStreamEnvelope<ConvertedDocumentDraft>;
  if (event.type === "error" && typeof event.code === "string") return event as unknown as LaunchStreamEnvelope<ConvertedDocumentDraft>;
  return null;
}

async function readJson(response: Response): Promise<ConvertedDocumentDraft> {
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok || !isDraft(payload)) throw new ConversionClientError();
  return payload;
}

async function readNdjson(
  response: Response,
  callbacks: ConversionCallbacks,
): Promise<ConvertedDocumentDraft> {
  if (!response.body) throw new ConversionClientError();

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let lastSequence = 0;
  let result: ConvertedDocumentDraft | null = null;

  const consume = (line: string) => {
    if (!line.trim()) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      throw new ConversionClientError();
    }
    const event = parseEnvelope(parsed);
    if (!event || event.sequence <= lastSequence) throw new ConversionClientError();
    lastSequence = event.sequence;
    if (event.type === "progress") {
      callbacks.onProgress?.(event);
    } else if (event.type === "result") {
      result = event.result;
    } else {
      throw new ConversionClientError();
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) consume(line);
    if (done) break;
  }
  if (buffer.trim()) consume(buffer);
  if (!response.ok || !result) throw new ConversionClientError();
  return result;
}

/**
 * Requests real conversion boundaries. JSON is retained only as a compatibility fallback;
 * callers receive no inferred intermediate state in that mode.
 */
export async function requestConvertedDocument(
  url: string,
  init: RequestInit,
  callbacks: ConversionCallbacks = {},
): Promise<ConvertedDocumentDraft> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/x-ndjson");
  const response = await fetch(url, { ...init, headers });
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (contentType.includes("application/x-ndjson")) return readNdjson(response, callbacks);
  callbacks.onJsonFallback?.();
  return readJson(response);
}

export const CONVERSION_STAGE_LABELS: Record<LaunchConversionStage, string> = {
  reading_strategy_memo: "Reading strategy memo",
  extracting_decisions: "Extracting decisions",
  mapping_tradeoffs: "Mapping tradeoffs",
  finding_risks: "Finding risks",
  building_visual_decision_room: "Building visual decision room",
};
