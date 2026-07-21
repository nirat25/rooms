/**
 * Semantic extraction (SEM-006) — Strategy Doc IR → SemanticArtifact via LLM.
 *
 * Contract (docs/rebuild-architecture.md §5.1):
 *  - The model returns ONLY the raw-extraction JSON shape below — never HTML,
 *    never TipTap JSON, never prose.
 *  - Every node needs ≥1 VERBATIM sourceQuote unless sourceStatus is
 *    "missing_evidence" (decisions ALWAYS need one).
 *  - extract.ts post-processes: stable `<kind>_<n>` ids in extraction order,
 *    relationship refs (title or 1-based index) resolved to ids,
 *    sourceQuotes → SourceRef[], then resolveSourceRefs + validateSemanticArtifact.
 *    Any validation failure throws — invalid artifacts are never returned.
 */

import { createHash } from "node:crypto";
import type { TipTapDoc } from "../ir.js";
import { complete, getModel } from "../convert/client.js";
import { tipTapDocToPromptText } from "../convert/ir-to-text.js";
import type {
  ActionNode,
  DecisionNode,
  RiskNode,
  SemanticArtifact,
  SemanticNode,
  SemanticNodeId,
  SemanticNodeKind,
  SemanticRelationships,
  SourceRef,
  SourceStatus,
  StakeholderNode,
  TradeoffNode,
} from "./types.js";
import { validateSemanticArtifact } from "./schema.js";
import { resolveSourceRefs } from "./sourceTrace.js";
import type { VisualPlan } from "../visual/types.js";
import { planVisuals } from "../visual/plan.js";

export const EXTRACT_PROMPT_VERSION = "extract-v2-semantic-json";

// ── Raw model output shape (§5.1) ────────────────────────────────────────────

/** What the LLM is asked to return. Node refs in relationships are titles or
 *  1-based indexes into `nodes` — ids are assigned by US, never the model. */
export interface RawExtractionNode {
  kind: SemanticNodeKind;
  title: string;
  summary: string;
  label?: string;
  sourceStatus?: SourceStatus;
  sourceQuotes?: string[];
  relationships?: Partial<Record<keyof SemanticRelationships, Array<string | number>>>;
  // kind-specific optionals
  likelihood?: RiskNode["likelihood"];
  impact?: RiskNode["impact"];
  dimension?: string;          // tradeoff
  owner?: string;              // action
  due?: string;                // action
  order?: number;              // action
  role?: string;               // stakeholder
}

export interface RawExtraction {
  title: string;
  bluf: string;
  thesis: string;
  primaryDecision?: {
    title: string;
    summary: string;
    question: string;
    recommendedOption?: string | number;
    sourceQuotes?: string[];
  };
  nodes: RawExtractionNode[];
}

export class ExtractionError extends Error {
  constructor(message: string, public readonly errors: string[] = []) {
    super(errors.length ? `${message}: ${errors.join("; ")}` : message);
    this.name = "ExtractionError";
  }
}

export type SemanticExtractionStage = "provider" | "parse" | "materialize";

/** Opaque boundary error: the cause is retained for server diagnostics but its message is never exposed. */
export class SemanticExtractionBoundaryError extends Error {
  constructor(public readonly stage: SemanticExtractionStage, cause: unknown) {
    super("semantic extraction failed", { cause });
    this.name = stage === "provider"
      ? "SemanticProviderError"
      : stage === "parse"
        ? "SemanticParseError"
        : "SemanticMaterializationError";
  }
}

// ── Prompt ───────────────────────────────────────────────────────────────────

const SYSTEM = `You are a rigorous strategy analyst. You read a strategy document and extract its
semantic decision model as JSON. You NEVER invent facts: every extracted node must be grounded in
the document via verbatim quotes. You return ONLY a JSON object — no prose, no markdown fences.

Node kinds (use exactly these strings):
decision, claim, evidence, assumption, risk, option, tradeoff, action, question, stakeholder.

Definitions:
- decision: a choice the document asks its readers to make or ratify.
- claim: an assertion the author argues for. evidence: data/facts backing a claim.
- assumption: something treated as true without evidence in the document.
- risk: a potential negative outcome (add "likelihood" and "impact": low|medium|high when the
  document indicates them; omit when it does not).
- option: a course of action considered. tradeoff: a comparison DIMENSION between options
  (e.g. "cost", "time to ship") — set "dimension".
- action: a concrete next step (add "owner"/"due" when stated). question: an open question.
- stakeholder: a person/role with a stake (add "role" when stated).

Rules:
1. Return ONLY this JSON shape:
{"title": string, "bluf": string, "thesis": string,
 "primaryDecision": {"title","summary","question","recommendedOption"?,"sourceQuotes":[string]},
 "nodes": [{"kind","title","summary","label"?,"sourceStatus"?,"sourceQuotes":[string],
            "relationships"?:{"supports"?|"contradicts"?|"dependsOn"?|"blocks"?|"ownedBy"?:
                              [title-or-1-based-index]},
            ...kind-specific fields}]}
2. "sourceQuotes" are VERBATIM spans copied character-for-character from the document. Each quote
   must be ONE contiguous span: never stitch separate sentences together, never insert "...",
   never paraphrase. Prefer a short exact span over a long approximate one. Every node needs at
   least one, UNLESS you mark it "sourceStatus":"missing_evidence" (use that for assumptions the
   document relies on but never states). The primaryDecision ALWAYS needs one.
3. "sourceStatus": "explicit" when the document states it outright, "inferred" when you had to
   read between lines (quote the lines), "missing_evidence" when there is no textual support.
4. "question" on the primaryDecision is the one-line ask a reviewer must answer.
5. In "relationships", refer to other nodes by their exact "title" or their 1-based index in the
   "nodes" array. You may also reference the primaryDecision by its exact "title" (e.g. a claim
   that supports the main decision). Do not invent ids.
6. "bluf" is ONE sentence: bottom line up front. "thesis" is the document's central argument.
7. Extract what is THERE. If the document has no options or no risks, return none. Never pad.
8. Do not include the primaryDecision again inside "nodes".`;

/** Build the user prompt. Exported for deterministic testing (no LLM call). */
export function buildExtractionPrompt(ir: TipTapDoc): string {
  const text = tipTapDocToPromptText(ir);
  return `Extract the semantic decision model from this strategy document.

SOURCE DOCUMENT (as structured text):
---
${text}
---

Return the JSON object now.`;
}

// ── Post-processing: raw JSON → SemanticArtifact ─────────────────────────────

const quoteToRefs = (quotes: string[] | undefined): SourceRef[] =>
  (Array.isArray(quotes) ? quotes : []).filter((q) => typeof q === "string" && q.trim() !== "").map((quote) => ({ quote }));

/** Stable artifact id from source identity + content (deterministic). */
export function artifactIdFor(ir: TipTapDoc): string {
  const hash = createHash("sha256")
    .update(ir.sourceFile)
    .update("\0")
    .update(tipTapDocToPromptText(ir))
    .digest("hex")
    .slice(0, 12);
  return `sa_${hash}`;
}

/**
 * Convert the raw model JSON into a validated SemanticArtifact.
 * Pure and deterministic — unit-tested without any network call.
 * Throws ExtractionError when the result fails schema validation.
 */
export function rawToArtifact(
  raw: RawExtraction,
  ir: TipTapDoc,
  extractedBy: string
): SemanticArtifact {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.nodes)) {
    throw new ExtractionError("model output is not a raw-extraction object");
  }

  const counters = new Map<SemanticNodeKind, number>();
  const nextId = (kind: SemanticNodeKind): SemanticNodeId => {
    const n = (counters.get(kind) ?? 0) + 1;
    counters.set(kind, n);
    return `${kind}_${n}`;
  };

  const nodes: SemanticNode[] = [];
  let primaryDecisionId: SemanticNodeId | undefined;

  if (raw.primaryDecision) {
    const pd = raw.primaryDecision;
    primaryDecisionId = nextId("decision");
    const decision: DecisionNode = {
      id: primaryDecisionId,
      kind: "decision",
      title: pd.title ?? "",
      summary: pd.summary ?? "",
      question: pd.question ?? "",
      sourceRefs: quoteToRefs(pd.sourceQuotes),
      sourceStatus: "explicit",
      status: "proposed",
    };
    nodes.push(decision);
  }

  // First pass: build nodes with ids in extraction order (validator enforces the rest).
  // rawIndex is the model's 1-based reference space over raw.nodes.
  const idByRawIndex = new Map<number, SemanticNodeId>();
  const idByTitle = new Map<string, SemanticNodeId>();

  // The primary decision lives OUTSIDE raw.nodes (prompt rule 8), so register its
  // title first — otherwise `claim supports -> <main decision>` is unexpressable
  // and every mind-map root would sit edge-less (review finding SF#2).
  if (raw.primaryDecision && primaryDecisionId) {
    const pdTitleKey = (raw.primaryDecision.title ?? "").trim().toLowerCase();
    if (pdTitleKey) idByTitle.set(pdTitleKey, primaryDecisionId);
  }

  raw.nodes.forEach((candidate, i) => {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return;
    const rn = candidate as RawExtractionNode;
    const kind = rn.kind as SemanticNodeKind;
    const id = nextId(kind);
    idByRawIndex.set(i + 1, id);
    const titleKey = (rn.title ?? "").trim().toLowerCase();
    if (titleKey && !idByTitle.has(titleKey)) idByTitle.set(titleKey, id);

    const base = {
      id,
      kind,
      title: rn.title ?? "",
      summary: rn.summary ?? "",
      ...(rn.label ? { label: rn.label } : {}),
      sourceRefs: quoteToRefs(rn.sourceQuotes),
      sourceStatus: (rn.sourceStatus ?? "explicit") as SourceStatus,
    };

    switch (kind) {
      case "risk": {
        const node: RiskNode = { ...base, kind };
        if (rn.likelihood) node.likelihood = rn.likelihood;
        if (rn.impact) node.impact = rn.impact;
        nodes.push(node);
        break;
      }
      case "tradeoff": {
        // Tradeoffs are comparison dimensions; fall back to the title when the
        // model omits "dimension" so the matrix always has a column name.
        const node: TradeoffNode = { ...base, kind, dimension: rn.dimension?.trim() || base.title };
        nodes.push(node);
        break;
      }
      case "action": {
        const node: ActionNode = { ...base, kind };
        if (rn.owner) node.owner = rn.owner;
        if (rn.due) node.due = rn.due;
        if (typeof rn.order === "number") node.order = rn.order;
        nodes.push(node);
        break;
      }
      case "stakeholder": {
        const node: StakeholderNode = { ...base, kind };
        if (rn.role) node.role = rn.role;
        nodes.push(node);
        break;
      }
      case "decision": {
        const node: DecisionNode = {
          ...base,
          kind,
          // Secondary decisions may lack a dedicated ask; reuse the summary so
          // the validator's non-empty-question rule stays meaningful.
          question: (rn as { question?: string }).question ?? base.summary,
        };
        nodes.push(node);
        break;
      }
      default:
        nodes.push({ ...base, kind } as SemanticNode);
    }
  });

  // Second pass: resolve relationship refs (title or 1-based index) → ids.
  // Unresolvable refs are DROPPED (recorded) rather than left dangling —
  // the validator would reject dangling ids and we'd lose the whole artifact
  // over one bad reference.
  const droppedRefs: string[] = [];
  const resolveRef = (ref: unknown): SemanticNodeId | undefined => {
    if (typeof ref === "number") return idByRawIndex.get(ref);
    if (typeof ref !== "string") return undefined;
    const trimmed = ref.trim();
    if (/^\d+$/.test(trimmed)) {
      const byIndex = idByRawIndex.get(Number(trimmed));
      if (byIndex) return byIndex;
    }
    return idByTitle.get(trimmed.toLowerCase());
  };

  raw.nodes.forEach((candidate, i) => {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return;
    const rn = candidate as RawExtractionNode;
    if (!rn.relationships) return;
    const node = nodes.find((n) => n.id === idByRawIndex.get(i + 1));
    if (!node) return;
    const rels: SemanticRelationships = {};
    for (const [relKind, refs] of Object.entries(rn.relationships)) {
      if (!Array.isArray(refs)) continue;
      const ids = refs
        .map((r) => {
          const id = resolveRef(r);
          if (!id) droppedRefs.push(`${node.id}.${relKind} -> ${JSON.stringify(r)}`);
          return id;
        })
        .filter((id): id is SemanticNodeId => !!id);
      if (ids.length) rels[relKind as keyof SemanticRelationships] = ids;
    }
    if (Object.keys(rels).length) node.relationships = rels;
  });

  // Resolve the recommended option against option nodes (title or index ref).
  if (raw.primaryDecision?.recommendedOption !== undefined && primaryDecisionId) {
    const recId = resolveRef(raw.primaryDecision.recommendedOption);
    const decision = nodes.find((n) => n.id === primaryDecisionId) as DecisionNode;
    if (recId && nodes.some((n) => n.id === recId && n.kind === "option")) {
      decision.recommendedOptionId = recId;
    } else if (raw.primaryDecision.recommendedOption !== undefined) {
      droppedRefs.push(
        `primaryDecision.recommendedOption -> ${JSON.stringify(raw.primaryDecision.recommendedOption)}`
      );
    }
  }

  const artifact: SemanticArtifact = {
    schemaVersion: 1,
    id: artifactIdFor(ir),
    sourceFile: ir.sourceFile,
    title: raw.title?.trim() || ir.sourceFile,
    bluf: raw.bluf ?? "",
    thesis: raw.thesis ?? "",
    ...(primaryDecisionId ? { primaryDecisionId } : {}),
    nodes,
    extractedBy,
  };

  const resolved = resolveSourceRefs(artifact, ir);
  const validation = validateSemanticArtifact(resolved);
  if (!validation.valid) {
    throw new ExtractionError("extracted artifact failed schema validation", validation.errors);
  }
  if (droppedRefs.length > 0) {
    // Not fatal — grounded nodes survive; the refs the model fumbled are logged
    // for the eval harness to count against extraction quality.
    console.warn(`[extract] dropped ${droppedRefs.length} unresolvable relationship ref(s): ${droppedRefs.join(", ")}`);
  }
  return resolved;
}

// ── LLM entry points ─────────────────────────────────────────────────────────

/** Strip accidental ```json … ``` fences (convert's stripFences only knows ```html). */
function stripJsonFences(s: string): string {
  return s
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

/** Parse the raw completion into RawExtraction (fences stripped defensively). */
export function parseRawExtraction(completion: string): RawExtraction {
  const jsonText = stripJsonFences(completion);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (e) {
    throw new ExtractionError(`model did not return valid JSON (${(e as Error).message})`);
  }
  return parsed as RawExtraction;
}

/** Extract a SemanticArtifact from IR via the configured LLM (role "extract"). */
export async function extractSemantic(ir: TipTapDoc, signal?: AbortSignal): Promise<SemanticArtifact> {
  let completion: string;
  try {
    completion = await complete({
      role: "extract",
      system: SYSTEM,
      user: buildExtractionPrompt(ir),
      maxTokens: 16384,
      signal,
    });
  } catch (error) {
    throw new SemanticExtractionBoundaryError("provider", error);
  }
  let parsed: RawExtraction;
  try {
    parsed = parseRawExtraction(completion);
  } catch (error) {
    throw new SemanticExtractionBoundaryError("parse", error);
  }
  try {
    return rawToArtifact(parsed, ir, getModel("extract"));
  } catch (error) {
    throw new SemanticExtractionBoundaryError("materialize", error);
  }
}

export interface SemanticPipelineOpts {
  /** Inject an extractor (e.g. mockExtract) — tests and MOCK_AI/PLAYWRIGHT_TEST paths. */
  extractor?: (ir: TipTapDoc) => Promise<SemanticArtifact> | SemanticArtifact;
}

export interface SemanticPipelineResult {
  semanticArtifact: SemanticArtifact;
  visualPlan: VisualPlan;
}

/**
 * Run the semantic side of the pipeline: IR → SemanticArtifact → VisualPlan.
 * Separate from runPipeline (HTML conversion) so the two fail independently
 * (ARCH DECISION, docs/rebuild-architecture.md §3.3).
 */
export async function runSemanticPipeline(
  ir: TipTapDoc,
  opts: SemanticPipelineOpts = {}
): Promise<SemanticPipelineResult> {
  const extractor = opts.extractor ?? extractSemantic;
  const semanticArtifact = await extractor(ir);
  return { semanticArtifact, visualPlan: planVisuals(semanticArtifact) };
}
