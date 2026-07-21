import assert from "node:assert/strict";
import test from "node:test";
import type { DocumentStateV2 } from "htmlcollab-app/persistence";
import { planVisuals } from "htmlcollab-app/visual";
import type { SemanticArtifact } from "htmlcollab-app/semantic";
import { PersistenceCommandService, CommandAuthorizationError, CommandStateError } from "./commands";
import { InMemoryPersistenceRepository } from "./fake";
import type { PersistedSnapshot } from "./repository";

const NOW = "2026-07-20T12:00:00.000Z";
const OWNER = "00000000-0000-4000-8000-000000000001";
const COLLABORATOR = "00000000-0000-4000-8000-000000000002";
const COMMENTER = "00000000-0000-4000-8000-000000000003";
const VIEWER = "00000000-0000-4000-8000-000000000004";
const OUTSIDER = "00000000-0000-4000-8000-000000000005";
const WORKSPACE = "00000000-0000-4000-8000-000000000010";
const DOCUMENT = "00000000-0000-4000-8000-000000000020";

function fixture(): PersistedSnapshot {
  const accounts = [OWNER, COLLABORATOR, COMMENTER, VIEWER, OUTSIDER].map((id, index) => ({
    id, username: `User${index}`, normalizedUsername: `user${index}`, passwordHash: "hash", createdAt: NOW, updatedAt: NOW,
  }));
  const state: DocumentStateV2 = {
    schemaVersion: 2, documentId: DOCUMENT, workspaceId: WORKSPACE, kind: "legacy", revision: 0,
    title: "Room", activeVersionNumber: 1,
    versions: [{ id: "v1", versionNumber: 1, html: "<p>Source</p>", status: "Draft", createdAt: NOW }],
    comments: [], verdicts: [], capabilities: [],
  };
  return {
    accounts,
    workspaces: [{ id: WORKSPACE, name: "Workspace", ownerAccountId: OWNER, createdAt: NOW, updatedAt: NOW }],
    workspaceMemberships: [
      { workspaceId: WORKSPACE, accountId: OWNER, role: "owner", createdAt: NOW },
      { workspaceId: WORKSPACE, accountId: OUTSIDER, role: "member", createdAt: NOW },
    ],
    roomMemberships: [
      { documentId: DOCUMENT, accountId: OWNER, role: "owner", createdAt: NOW },
      { documentId: DOCUMENT, accountId: COLLABORATOR, role: "collaborator", createdAt: NOW },
      { documentId: DOCUMENT, accountId: COMMENTER, role: "commenter", createdAt: NOW },
      { documentId: DOCUMENT, accountId: VIEWER, role: "viewer", createdAt: NOW },
    ],
    documents: [state], roomInvitations: [], documentMetadata: [], auditEvents: [], agentRuns: [],
  };
}

function harness() {
  let sequence = 0;
  const repository = new InMemoryPersistenceRepository(fixture());
  const service = new PersistenceCommandService(repository, {
    now: () => new Date(NOW),
    id: () => `generated-${++sequence}`,
  });
  return { repository, service };
}

function semanticFixture(): SemanticArtifact {
  return {
    schemaVersion: 1, id: "artifact-1", sourceFile: "memo.md", title: "Decision", bluf: "Choose the recommended option.", thesis: "A strategy decision.", extractedBy: "mock", primaryDecisionId: "decision_1",
    nodes: [
      { id: "decision_1", kind: "decision", title: "Choose", summary: "Choose the recommendation.", question: "Which option?", sourceRefs: [{ quote: "Choose" }], sourceStatus: "explicit" },
      { id: "risk_1", kind: "risk", title: "Delivery risk", summary: "Delivery could slip.", sourceRefs: [{ quote: "Risk" }], sourceStatus: "explicit", likelihood: "medium", impact: "high" },
    ],
  };
}

function decisionHarness() {
  const seeded = fixture();
  const artifact = semanticFixture();
  seeded.documents = [{ ...seeded.documents[0]!, kind: "decision_room", semanticArtifact: artifact, visualPlan: planVisuals(artifact) }];
  let sequence = 0;
  const repository = new InMemoryPersistenceRepository(seeded);
  const service = new PersistenceCommandService(repository, {
    now: () => new Date(NOW), id: () => `outcome-${++sequence}`,
  });
  return { repository, service };
}

const textTarget = { type: "text" as const, quote: "Source", prefix: "", suffix: "" };

test("viewer is read/Ask-only while commenter can create and manage only an authored thread", async () => {
  const { service } = harness();
  await assert.rejects(service.createComment({ accountId: VIEWER, documentId: DOCUMENT, expectedRevision: 0, body: "No", target: textTarget }), CommandAuthorizationError);

  const created = await service.createComment({ accountId: COMMENTER, documentId: DOCUMENT, expectedRevision: 0, body: "Question", target: textTarget });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(created.value.author, COMMENTER);
  assert.equal(created.state.revision, 1);

  await assert.rejects(service.resolveComment({ accountId: VIEWER, documentId: DOCUMENT, expectedRevision: 1, threadId: created.value.id }), CommandAuthorizationError);
  const resolved = await service.resolveComment({ accountId: COMMENTER, documentId: DOCUMENT, expectedRevision: 1, threadId: created.value.id });
  assert.equal(resolved.ok, true);
  if (!resolved.ok) return;
  assert.equal(resolved.value.resolution?.resolvedBy, COMMENTER);

  const second = await service.createComment({ accountId: COLLABORATOR, documentId: DOCUMENT, expectedRevision: 2, body: "Flag", target: textTarget });
  assert.equal(second.ok, true);
  if (!second.ok) return;
  await assert.rejects(service.resolveComment({ accountId: COMMENTER, documentId: DOCUMENT, expectedRevision: 3, threadId: second.value.id }), CommandAuthorizationError);
  const anyThread = await service.resolveComment({ accountId: COLLABORATOR, documentId: DOCUMENT, expectedRevision: 3, threadId: second.value.id });
  assert.equal(anyThread.ok, true);
});

test("revision conflicts are stable and create no audit side effect", async () => {
  const { repository, service } = harness();
  const first = await service.setOwnVerdict({ accountId: COMMENTER, documentId: DOCUMENT, expectedRevision: 0, verdict: "approve" });
  assert.equal(first.ok, true);
  const stale = await service.setOwnVerdict({ accountId: COMMENTER, documentId: DOCUMENT, expectedRevision: 0, verdict: "block" });
  assert.deepEqual(stale, { ok: false, status: 409, code: "revision_conflict", currentRevision: 1 });
  const snapshot = await repository.inspectSnapshot();
  assert.equal(snapshot.auditEvents?.length, 1);
  assert.deepEqual(snapshot.documents[0]!.verdicts, [{ accountId: COMMENTER, verdict: "approve", updatedAt: NOW }]);
});

test("membership commands preserve owner invariants and authority changes immediately", async () => {
  const { repository, service } = harness();
  await assert.rejects(service.changeRoomRole({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: 0, targetAccountId: OWNER, role: "viewer" }), CommandStateError);
  await assert.rejects(service.removeRoomMember({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: 0, targetAccountId: OWNER }), CommandStateError);

  const transferred = await service.transferRoomOwnership({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: 0, targetAccountId: COLLABORATOR });
  assert.equal(transferred.ok, true);
  assert.equal(await repository.getRoomRole(OWNER, DOCUMENT), "collaborator");
  assert.equal(await repository.getRoomRole(COLLABORATOR, DOCUMENT), "owner");
  await assert.rejects(service.changeRoomRole({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: 1, targetAccountId: COMMENTER, role: "viewer" }), CommandAuthorizationError);
});

test("declined, revoked, and expired room invitations do not block a fresh invitation", async () => {
  const seeded = fixture();
  seeded.roomInvitations = [
    { id: "declined", documentId: DOCUMENT, normalizedUsername: "declined-user", role: "viewer", status: "declined", invitedByAccountId: OWNER, createdAt: NOW, expiresAt: "2027-07-20T12:00:00.000Z" },
    { id: "revoked", documentId: DOCUMENT, normalizedUsername: "revoked-user", role: "viewer", status: "revoked", invitedByAccountId: OWNER, createdAt: NOW, expiresAt: "2027-07-20T12:00:00.000Z" },
    { id: "expired", documentId: DOCUMENT, normalizedUsername: "expired-user", role: "viewer", status: "pending", invitedByAccountId: OWNER, createdAt: NOW, expiresAt: "2020-07-20T12:00:00.000Z" },
    { id: "active", documentId: DOCUMENT, normalizedUsername: "active-user", role: "viewer", status: "pending", invitedByAccountId: OWNER, createdAt: NOW, expiresAt: "2027-07-20T12:00:00.000Z" },
  ];
  let sequence = 0;
  const repository = new InMemoryPersistenceRepository(seeded);
  const service = new PersistenceCommandService(repository, { now: () => new Date(NOW), id: () => `reinvite-${++sequence}` });
  let revision = 0;
  for (const normalizedUsername of ["declined-user", "revoked-user", "expired-user"]) {
    const invited = await service.inviteRoomMember({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: revision, normalizedUsername, role: "viewer", expiresAt: "2027-07-21T12:00:00.000Z" });
    assert.equal(invited.ok, true);
    revision += 1;
  }
  await assert.rejects(
    service.inviteRoomMember({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: revision, normalizedUsername: "active-user", role: "viewer", expiresAt: "2027-07-21T12:00:00.000Z" }),
    CommandStateError,
  );
});

test("Ask stores only redacted success metadata and Export creates audit only", async () => {
  const { repository, service } = harness();
  const ask = await service.recordSuccessfulAsk({
    accountId: VIEWER, documentId: DOCUMENT, expectedRevision: 0, model: "safe-model", preset: "skeptic",
    semanticArtifactFingerprint: "a".repeat(64),
    ...({ prompt: "SECRET PROMPT", answer: "SECRET ANSWER", rawProviderPayload: "SECRET RAW" } as object),
  });
  assert.equal(ask.ok, true);
  const exported = await service.recordSuccessfulExport({ accountId: COLLABORATOR, documentId: DOCUMENT, expectedRevision: 1 });
  assert.equal(exported.ok, true);
  const snapshot = await repository.inspectSnapshot();
  assert.equal(snapshot.agentRuns?.length, 1);
  assert.equal(snapshot.auditEvents?.length, 2);
  const serialized = JSON.stringify({ agentRuns: snapshot.agentRuns, auditEvents: snapshot.auditEvents });
  assert.doesNotMatch(serialized, /SECRET|prompt|answer|rawProviderPayload/i);
});

test("reads create no audit and direct room membership—not workspace membership—authorizes room access", async () => {
  const { repository } = harness();
  assert.equal(await repository.readRoom(OUTSIDER, DOCUMENT), null);
  assert.ok(await repository.readRoom(VIEWER, DOCUMENT));
  await repository.listDocuments(VIEWER, WORKSPACE);
  await repository.listWorkspaces(OWNER);
  assert.deepEqual((await repository.inspectSnapshot()).auditEvents, []);
});

test("only the workspace owner can create a document and creator receives direct owner membership", async () => {
  const { repository, service } = harness();
  await assert.rejects(service.createDocument({ accountId: OUTSIDER, workspaceId: WORKSPACE, title: "Denied", html: "<p>x</p>" }));
  const created = await service.createDocument({ accountId: OWNER, workspaceId: WORKSPACE, title: "Created", html: "<p>x</p>" });
  assert.equal(created.revision, 0);
  assert.equal(await repository.getRoomRole(OWNER, created.documentId), "owner");
  const snapshot = await repository.inspectSnapshot();
  assert.equal(snapshot.auditEvents?.at(-1)?.type, "document.created");
});

test("archive and version capabilities are server-enforced", async () => {
  const { service } = harness();
  await assert.rejects(service.createVersion({ accountId: COMMENTER, documentId: DOCUMENT, expectedRevision: 0, html: "<p>v2</p>" }), CommandAuthorizationError);
  const version = await service.createVersion({ accountId: COLLABORATOR, documentId: DOCUMENT, expectedRevision: 0, html: "<p>v2</p>" });
  assert.equal(version.ok, true);
  await assert.rejects(service.publishVersion({ accountId: COLLABORATOR, documentId: DOCUMENT, expectedRevision: 1, versionNumber: 2 }), CommandAuthorizationError);
  const published = await service.publishVersion({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: 1, versionNumber: 2 });
  assert.equal(published.ok, true);
  const archived = await service.archiveRoom({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: 2 });
  assert.equal(archived.ok, true);
  await assert.rejects(service.setOwnVerdict({ accountId: COMMENTER, documentId: DOCUMENT, expectedRevision: 3, verdict: "approve" }), CommandStateError);
});

test("explicit outcome lifecycle starts at first Live, is owner-only, and is revision guarded", async () => {
  const { repository, service } = decisionHarness();
  await assert.rejects(service.markDecisionDecided({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: 0 }), CommandStateError);
  const published = await service.publishVersion({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: 0, versionNumber: 1 });
  assert.equal(published.ok, true);
  await assert.rejects(service.markDecisionDecided({ accountId: COLLABORATOR, documentId: DOCUMENT, expectedRevision: 1 }), CommandAuthorizationError);
  const decided = await service.markDecisionDecided({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: 1 });
  assert.equal(decided.ok, true);
  if (!decided.ok) return;
  assert.equal(decided.value.outcome?.status, "decided");
  assert.equal(decided.value.outcome?.startedAt, Date.parse(NOW));
  assert.equal(decided.value.outcome?.firstDecidedAt, Date.parse(NOW));
  const stale = await service.markDecisionRelitigated({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: 1, reason: "new_evidence" });
  assert.deepEqual(stale, { ok: false, status: 409, code: "revision_conflict", currentRevision: 2 });
  const reopened = await service.markDecisionRelitigated({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: 2, reason: "new_evidence" });
  assert.equal(reopened.ok, true);
  const snapshot = await repository.inspectSnapshot();
  assert.deepEqual(snapshot.decisionOutcomeEvents?.map((event) => event.type), ["decided", "relitigated"]);
  assert.deepEqual(snapshot.auditEvents?.slice(-2).map((event) => event.type), ["decision.decided", "decision.relitigated"]);
});

test("a prior Live clock does not let an active Draft be marked Decided", async () => {
  const { repository, service } = decisionHarness();
  const firstLive = await service.publishVersion({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: 0, versionNumber: 1 });
  assert.equal(firstLive.ok, true);
  const draft = await service.createVersion({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: 1, html: "<p>v2 draft</p>" });
  assert.equal(draft.ok, true);

  await assert.rejects(
    service.markDecisionDecided({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: 2 }),
    /active version must be Live/,
  );
  assert.deepEqual((await repository.readRoomOutcomes(OWNER, DOCUMENT))?.outcomeEvents, []);

  const secondLive = await service.publishVersion({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: 2, versionNumber: 2 });
  assert.equal(secondLive.ok, true);
  const decided = await service.markDecisionDecided({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: 3 });
  assert.equal(decided.ok, true, "the current Live version can be marked Decided");
});

test("risk dispositions require a current semantic risk and are collaborator-authorized without read tracking", async () => {
  const { repository, service } = decisionHarness();
  await assert.rejects(service.setRiskDisposition({ accountId: VIEWER, documentId: DOCUMENT, expectedRevision: 0, semanticNodeId: "risk_1", disposition: "mitigated" }), CommandAuthorizationError);
  await assert.rejects(service.setRiskDisposition({ accountId: COLLABORATOR, documentId: DOCUMENT, expectedRevision: 0, semanticNodeId: "decision_1", disposition: "mitigated" }));
  const set = await service.setRiskDisposition({ accountId: COLLABORATOR, documentId: DOCUMENT, expectedRevision: 0, semanticNodeId: "risk_1", disposition: "mitigated" });
  assert.equal(set.ok, true);
  const beforeRead = (await repository.inspectSnapshot()).auditEvents?.length;
  const visible = await repository.readRoomOutcomes(VIEWER, DOCUMENT);
  assert.equal(visible?.riskDispositions[0]?.disposition, "mitigated");
  assert.equal((await repository.inspectSnapshot()).auditEvents?.length, beforeRead, "outcome reads must not audit viewing");
  assert.equal(await repository.readRoomOutcomes(OUTSIDER, DOCUMENT), null, "workspace membership must not disclose outcomes");
});

test("first Live initializes a pre-existing open outcome clock exactly once", async () => {
  const { repository, service } = decisionHarness();
  const disposition = await service.setRiskDisposition({ accountId: COLLABORATOR, documentId: DOCUMENT, expectedRevision: 0, semanticNodeId: "risk_1", disposition: "accepted" });
  assert.equal(disposition.ok, true);
  const published = await service.publishVersion({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: 1, versionNumber: 1 });
  assert.equal(published.ok, true);
  const afterFirstLive = await repository.readRoomOutcomes(OWNER, DOCUMENT);
  assert.equal(afterFirstLive?.outcome?.startedAt, Date.parse(NOW));
  const second = await service.publishVersion({ accountId: OWNER, documentId: DOCUMENT, expectedRevision: 2, versionNumber: 1 });
  assert.equal(second.ok, true);
  assert.equal((await repository.readRoomOutcomes(OWNER, DOCUMENT))?.outcome?.startedAt, Date.parse(NOW));
});
