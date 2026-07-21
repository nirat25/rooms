import assert from "node:assert/strict";
import test from "node:test";
import type { TipTapDoc } from "htmlcollab-app/ingest";
import type { SemanticArtifact } from "htmlcollab-app/semantic";
import type { VisualPlan } from "htmlcollab-app/visual";
import { validateLaunchStream } from "htmlcollab-app/launch";
import {
  ConversionAbortedError,
  inspectTradeoffMappings,
  orchestrateConversion,
  semanticDegradationDiagnostic,
} from "./orchestrate";

const ir: TipTapDoc = {
  type: "doc",
  docType: "auto",
  content: [{ type: "paragraph", attrs: {}, content: [{ type: "text", text: "Should we do the thing?" }] }],
  sourceFile: "memo.html",
};

const artifact: SemanticArtifact = {
  schemaVersion: 1,
  id: "artifact_test",
  sourceFile: "memo.html",
  title: "Test strategy",
  bluf: "Choose the option with the strongest evidence.",
  thesis: "A test thesis.",
  primaryDecisionId: "decision_1",
  extractedBy: "test",
  nodes: [
    { id: "decision_1", kind: "decision", title: "Choose", summary: "Choose the option.", question: "Should we do the thing?", sourceStatus: "explicit", sourceRefs: [{ quote: "Should we do the thing?" }] },
    { id: "risk_1", kind: "risk", title: "Risk", summary: "A risk.", sourceStatus: "explicit", sourceRefs: [{ quote: "risk" }] },
    { id: "tradeoff_1", kind: "tradeoff", title: "Speed", dimension: "speed", summary: "A tradeoff.", sourceStatus: "explicit", sourceRefs: [{ quote: "speed" }], relationships: { dependsOn: ["decision_1"] } },
    { id: "action_1", kind: "action", title: "Act", summary: "Do it.", sourceStatus: "explicit", sourceRefs: [{ quote: "act" }] },
  ],
};

const visualPlan: VisualPlan = { schemaVersion: 1, artifactId: artifact.id, blocks: [] };
const source = { kind: "raw-html" as const, html: "<p>memo</p>", fileName: "memo.html" };

test("orchestrates real boundaries into an ordered NDJSON-compatible stream", async () => {
  const events: unknown[] = [];
  const operationOrder: string[] = [];
  const result = await orchestrateConversion({
    source,
    onEvent: (event) => events.push(event),
    operations: {
      ingest: async () => ir,
      semantic: async () => { operationOrder.push("extract"); return artifact; },
      plan: () => { operationOrder.push("plan"); return visualPlan; },
      convert: async () => { operationOrder.push("convert"); return { html: "<article>converted</article>", warnings: [] }; },
    },
  });

  assert.deepEqual(result.result.counts, { decisions: 1, risks: 1, tradeoffs: 1, actions: 1 });
  assert.equal(result.result.generatedTitle, "Test strategy");
  assert.equal(result.result.oneSentenceSummary, artifact.bluf);
  assert.deepEqual(operationOrder, ["extract", "plan", "convert"]);
  assert.deepEqual(inspectTradeoffMappings(artifact), { options: 0, tradeoffs: 1, relationships: 1 });
  assert.equal(validateLaunchStream(events).valid, true);
  assert.deepEqual(
    events.filter((event): event is { type: "progress"; stage: string; state: string } =>
      typeof event === "object" && event !== null && (event as { type?: unknown }).type === "progress",
    ).map((event) => `${event.stage}:${event.state}`),
    [
      "reading_strategy_memo:started", "reading_strategy_memo:completed",
      "extracting_decisions:started", "extracting_decisions:completed",
      "mapping_tradeoffs:started", "mapping_tradeoffs:completed",
      "finding_risks:started", "finding_risks:completed",
      "building_visual_decision_room:started", "building_visual_decision_room:completed",
    ],
  );
  assert.equal((events.at(-1) as { type: string }).type, "result");
});

test("degrades semantic extraction truthfully without fake finding counts", async () => {
  const events: unknown[] = [];
  const result = await orchestrateConversion({
    source,
    onEvent: (event) => events.push(event),
    operations: {
      ingest: async () => ir,
      semantic: async () => { throw new Error("provider detail must not escape"); },
      convert: async () => ({ html: "<article>legacy</article>", warnings: [] }),
    },
  });

  assert.equal(result.result.roomKind, "legacy");
  assert.equal(result.result.counts, undefined);
  assert.match(result.result.warnings.join(" "), /Semantic extraction was unavailable/);
  assert.equal(validateLaunchStream(events).valid, true);
  assert.deepEqual(
    events.filter((event): event is { type: "progress"; stage: string; state: string } =>
      typeof event === "object" && event !== null && (event as { type?: unknown }).type === "progress",
    ).map((event) => `${event.stage}:${event.state}`),
    [
      "reading_strategy_memo:started", "reading_strategy_memo:completed",
      "extracting_decisions:started", "extracting_decisions:skipped",
      "mapping_tradeoffs:skipped", "finding_risks:skipped",
      "building_visual_decision_room:started", "building_visual_decision_room:completed",
    ],
  );
});

test("forwards caller cancellation into the semantic boundary and stops before later stages", async () => {
  const controller = new AbortController();
  const events: unknown[] = [];
  let receivedSignal: AbortSignal | undefined;
  await assert.rejects(orchestrateConversion({
    source,
    signal: controller.signal,
    onEvent: (event) => events.push(event),
    operations: {
      ingest: async () => ir,
      semantic: async (_ir, options) => {
        receivedSignal = options?.signal;
        controller.abort();
        return artifact;
      },
    },
  }), ConversionAbortedError);
  assert.equal(receivedSignal, controller.signal);
  assert.deepEqual(
    events.filter((event): event is { type: "progress"; stage: string; state: string } =>
      typeof event === "object" && event !== null && (event as { type?: unknown }).type === "progress",
    ).map((event) => `${event.stage}:${event.state}`),
    [
      "reading_strategy_memo:started", "reading_strategy_memo:completed",
      "extracting_decisions:started",
    ],
  );
});

test("semantic degradation diagnostics exclude provider messages and invalid status values", () => {
  const providerError = Object.assign(new Error("secret provider response and document text"), {
    name: "APIError",
    status: 429,
    response: { body: "must never be logged" },
    stack: "APIError: private\n    at completeOpenAI (/private/provider.ts:1:1)",
  });
  assert.deepEqual(semanticDegradationDiagnostic(providerError), { errorName: "APIError", site: "provider_client", status: 429 });
  assert.deepEqual(semanticDegradationDiagnostic({ status: 200, message: "private" }), { errorName: "UnknownError" });
  assert.deepEqual(
    semanticDegradationDiagnostic(new TypeError("sourceQuotes.filter is not a function: private document text")),
    { errorName: "TypeError", category: "invalid_array_field" },
  );
  assert.deepEqual(
    semanticDegradationDiagnostic(Object.assign(new Error("opaque"), {
      name: "SemanticMaterializationError",
      cause: new TypeError("Cannot read properties of null (reading 'kind')"),
    })),
    { errorName: "SemanticMaterializationError", category: "invalid_node_entry" },
  );
});
