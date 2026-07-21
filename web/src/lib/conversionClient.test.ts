import assert from "node:assert/strict";
import test from "node:test";
import { requestConvertedDocument } from "./conversionClient";

const result = {
  success: true,
  fileName: "memo.html",
  html: "<h1>Decision memo</h1>",
  warnings: [],
  result: {
    schemaVersion: 1,
    artifactId: "artifact-1",
    generatedTitle: "Decision memo",
    oneSentenceSummary: "Choose the focused option.",
    counts: { decisions: 1, risks: 0, tradeoffs: 1, actions: 2 },
    roomKind: "decision_room",
    warnings: [],
  },
};

test("reads real NDJSON conversion boundaries without inventing steps", async () => {
  const originalFetch = globalThis.fetch;
  const received: string[] = [];
  globalThis.fetch = async () => new Response([
    JSON.stringify({ schemaVersion: 1, type: "progress", sequence: 1, stage: "reading_strategy_memo", state: "started" }),
    JSON.stringify({ schemaVersion: 1, type: "progress", sequence: 2, stage: "reading_strategy_memo", state: "completed" }),
    JSON.stringify({ schemaVersion: 1, type: "result", sequence: 3, result }),
  ].join("\n") + "\n", { headers: { "content-type": "application/x-ndjson" } });

  try {
    const converted = await requestConvertedDocument("/api/collab/convert", { method: "POST" }, {
      onProgress: (event) => received.push(`${event.stage}:${event.state}`),
    });
    assert.deepEqual(received, ["reading_strategy_memo:started", "reading_strategy_memo:completed"]);
    assert.equal(converted.result.generatedTitle, "Decision memo");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("uses JSON compatibility mode without emitting inferred progress", async () => {
  const originalFetch = globalThis.fetch;
  let fallback = false;
  globalThis.fetch = async () => Response.json(result);

  try {
    const converted = await requestConvertedDocument("/api/collab/convert", { method: "POST" }, {
      onProgress: () => assert.fail("JSON compatibility mode must not invent progress"),
      onJsonFallback: () => { fallback = true; },
    });
    assert.equal(fallback, true);
    assert.equal(converted.result.counts?.actions, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
