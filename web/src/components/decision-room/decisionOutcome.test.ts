import assert from "node:assert/strict";
import test from "node:test";
import {
  currentRiskDisposition,
  formatOutcomeDuration,
  markDecidedControl,
  outcomeStatusLabel,
} from "./decisionOutcome";

test("outcome display helpers preserve explicit lifecycle semantics", () => {
  assert.equal(outcomeStatusLabel(null), "Not yet Live");
  assert.equal(outcomeStatusLabel("open"), "Open");
  assert.equal(outcomeStatusLabel("decided"), "Decided");
  assert.equal(formatOutcomeDuration(null), "No decision recorded");
  assert.equal(formatOutcomeDuration(65 * 60_000), "1h 5m");
});

test("missing risk dispositions remain explicitly open", () => {
  const dispositions = [{ semanticNodeId: "risk_1", disposition: "mitigated" as const }];
  assert.equal(currentRiskDisposition("risk_1", dispositions), "mitigated");
  assert.equal(currentRiskDisposition("risk_2", dispositions), "open");
});

test("mark-Decided control follows the active-version lifecycle rather than a prior Live clock", () => {
  assert.deepEqual(markDecidedControl(false, 1), {
    disabled: true,
    title: "The active version is Draft. Publish it before marking this decision Decided.",
  });
  assert.deepEqual(markDecidedControl(true, null), {
    disabled: true,
    title: "The active Live version is still initializing. Refresh and try again.",
  });
  assert.deepEqual(markDecidedControl(true, 1), { disabled: false });
});
