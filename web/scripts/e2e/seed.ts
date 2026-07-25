/**
 * Non-HTTP Phase-9 E2E fixture ingress.
 *
 * This intentionally refuses to run unless an operator opts in with both
 * E2E_MODE=true and an absolute temporary JSON database path outside the
 * repository. It uses the real persistence adapter and scrypt password hashes
 * so browser coverage exercises the normal credentials flow—never a reset
 * endpoint or test-session bypass.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { lstat, mkdir, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JsonPersistenceRepository } from "../../src/server/persistence";
import { hashPassword } from "../../src/server/auth/password";
import { heuristicExtract } from "htmlcollab-app/semantic";
import { planVisuals } from "htmlcollab-app/visual";
import type { DocumentStateV2 } from "htmlcollab-app/persistence";
import type { SemanticArtifact } from "htmlcollab-app/semantic";
import type { PersistedSnapshot } from "../../src/server/persistence";

const NOW = "2026-07-20T12:00:00.000Z";
const PASSWORD = "phase9-e2e-password";
const IDS = {
  owner: "10000000-0000-4000-8000-000000000001",
  collaborator: "10000000-0000-4000-8000-000000000002",
  commenter: "10000000-0000-4000-8000-000000000003",
  viewer: "10000000-0000-4000-8000-000000000004",
  workspace: "10000000-0000-4000-8000-000000000010",
  semanticRoom: "10000000-0000-4000-8000-000000000020",
  legacyRoom: "10000000-0000-4000-8000-000000000021",
  richDemo: "10000000-0000-4000-8000-000000000030",
  phase10Owner: "20000000-0000-4000-8000-000000000001",
  phase10Collaborator: "20000000-0000-4000-8000-000000000002",
  phase10Viewer: "20000000-0000-4000-8000-000000000003",
  phase10Unrelated: "20000000-0000-4000-8000-000000000004",
  phase10Declinee: "20000000-0000-4000-8000-000000000005",
  phase10Expired: "20000000-0000-4000-8000-000000000006",
  phase10Revoked: "20000000-0000-4000-8000-000000000007",
  phase10Workspace: "20000000-0000-4000-8000-000000000010",
  phase10InviteRoom: "20000000-0000-4000-8000-000000000020",
  phase10OutcomeRoom: "20000000-0000-4000-8000-000000000021",
  phase10LegacyRoom: "20000000-0000-4000-8000-000000000022",
} as const;

async function assertE2eEnvironment(): Promise<string> {
  if (process.env.E2E_MODE !== "true") throw new Error("Refusing E2E seed: E2E_MODE=true is required");
  if (process.env.NODE_ENV === "production") throw new Error("Refusing E2E seed in production");
  const configured = process.env.COLLAB_JSON_DB_PATH;
  const outputConfigured = process.env.E2E_OUTPUT_DIR;
  if (!configured || !path.isAbsolute(configured) || !outputConfigured || !path.isAbsolute(outputConfigured)) {
    throw new Error("Refusing E2E seed: E2E_OUTPUT_DIR and COLLAB_JSON_DB_PATH must be explicit and absolute");
  }
  const outputDir = path.resolve(outputConfigured);
  const filePath = path.resolve(configured);
  const forbidden = path.resolve(process.cwd(), "data", "db.json");
  if (filePath === forbidden || filePath.endsWith(`${path.sep}web${path.sep}data${path.sep}db.json`)) {
    throw new Error("Refusing E2E seed: checked-in web/data/db.json is never a test target");
  }
  // A temp location prevents this script being pointed at a developer's local
  // fixture by accident. CI may use the OS temp directory on any platform.
  const tempRoots = [process.env.TMPDIR, "/tmp", "/private/tmp"].filter((value): value is string => Boolean(value)).map((value) => path.resolve(value));
  const isDescendant = (candidate: string, parent: string) => {
    const relative = path.relative(parent, candidate);
    return relative !== "" && !relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative);
  };
  await mkdir(outputDir, { recursive: true, mode: 0o700 });
  if ((await lstat(outputDir)).isSymbolicLink()) throw new Error("Refusing E2E seed: E2E_OUTPUT_DIR may not be a symlink");
  const realOutputDir = await realpath(outputDir);
  if (!tempRoots.some((tempRoot) => realOutputDir === tempRoot || isDescendant(realOutputDir, tempRoot))) {
    throw new Error("Refusing E2E seed: E2E_OUTPUT_DIR must live under the OS temp directory");
  }
  if (!isDescendant(filePath, outputDir)) {
    throw new Error("Refusing E2E seed: COLLAB_JSON_DB_PATH must be under E2E_OUTPUT_DIR");
  }
  try {
    if ((await lstat(filePath)).isSymbolicLink()) throw new Error("Refusing E2E seed: database path may not be a symlink");
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  return path.join(realOutputDir, path.relative(outputDir, filePath));
}

function account(id: string, username: string) {
  return { id, username, normalizedUsername: username.toLowerCase(), passwordHash: hashPassword(PASSWORD), createdAt: NOW, updatedAt: NOW };
}

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** A rich, real converted artifact ("Should We Sunset Anchor Classic?") so the
 *  seeded decision room populates EVERY tab (Brief, Map, Tradeoffs, Risks,
 *  Actions, Source) — a single-sentence heuristic doc leaves Map/Tradeoffs/Risks
 *  empty and the room reads as broken. Sourced from a real GDoc-paste
 *  conversion; regenerate by exporting any full artifact to demo-artifact.json. */
function demoArtifact(): SemanticArtifact {
  return JSON.parse(readFileSync(path.join(HERE, "demo-artifact.json"), "utf8")) as SemanticArtifact;
}

function demoSourceHtml(): string {
  return readFileSync(path.join(HERE, "demo-source.html"), "utf8");
}

// The pinned specs identify this room by the exact title "E2E strategy
// decision" — keep it as the original heuristic (thin) fixture. The RICH
// six-tab demo lives in richDemoState() as a separate room (below).
function semanticState(): DocumentStateV2 {
  const artifact = heuristicExtract({
    type: "doc",
    sourceFile: "e2e-strategy.html",
    docType: "auto",
    content: [
      { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "E2E strategy decision" }] },
      { type: "paragraph", attrs: {}, content: [{ type: "text", text: "Approve the staged rollout after reviewing its customer and delivery risks." }] },
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Next actions" }] },
      { type: "bulletList", attrs: {}, content: [{ type: "listItem", attrs: {}, content: [{ type: "paragraph", attrs: {}, content: [{ type: "text", text: "Validate owner feedback before launch" }] }] }] },
    ],
  });
  return {
    schemaVersion: 2, documentId: IDS.semanticRoom, workspaceId: IDS.workspace, kind: "decision_room", revision: 0,
    title: artifact.title, activeVersionNumber: 1,
    versions: [{ id: "semantic-v1", versionNumber: 1, html: "<main id=\"decision\"><h1>E2E strategy decision</h1><p>Approve the staged rollout after reviewing its customer and delivery risks.</p></main>", status: "Draft", createdAt: NOW }],
    comments: [], verdicts: [], semanticArtifact: artifact, visualPlan: planVisuals(artifact), capabilities: [],
  };
}

// Rich demo room (owner-only) so manual testing can click through EVERY tab —
// Brief, Map, Tradeoffs, Risks, Actions, Source — without spending LLM tokens.
function richDemoState(): DocumentStateV2 {
  const artifact = demoArtifact();
  return {
    schemaVersion: 2, documentId: IDS.richDemo, workspaceId: IDS.workspace, kind: "decision_room", revision: 0,
    title: artifact.title, activeVersionNumber: 1,
    versions: [{ id: "rich-demo-v1", versionNumber: 1, html: demoSourceHtml(), status: "Draft", createdAt: NOW }],
    comments: [], verdicts: [], semanticArtifact: artifact, visualPlan: planVisuals(artifact), capabilities: [],
  };
}

function legacyState(): DocumentStateV2 {
  return {
    schemaVersion: 2, documentId: IDS.legacyRoom, workspaceId: IDS.workspace, kind: "legacy", revision: 0,
    title: "E2E legacy document", activeVersionNumber: 1,
    versions: [{ id: "legacy-v1", versionNumber: 1, html: "<article id=\"legacy-source\"><h1>E2E legacy document</h1><p>Raw HTML stays on the legacy review surface.</p></article>", status: "Draft", createdAt: NOW }],
    comments: [], verdicts: [], capabilities: [],
  };
}

function phase10Artifact(sourceFile: string, title: string): SemanticArtifact {
  const artifact = heuristicExtract({
    type: "doc",
    sourceFile,
    docType: "auto",
    content: [
      { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: title }] },
      { type: "paragraph", attrs: {}, content: [{ type: "text", text: "Approve the staged strategy decision with an explicit delivery risk." }] },
    ],
  });
  return {
    ...artifact,
    nodes: [...artifact.nodes, {
      id: "risk_1", kind: "risk", title: "Delivery risk", summary: "The staged delivery could slip.",
      sourceRefs: [{ quote: "explicit delivery risk" }], sourceStatus: "explicit", likelihood: "medium", impact: "high",
    }],
  };
}

function phase10DecisionState(
  documentId: string,
  title: string,
  activeDraft = false,
): DocumentStateV2 {
  const artifact = phase10Artifact(`${documentId}.html`, title);
  const versions: Array<DocumentStateV2["versions"][number]> = [{
    id: `${documentId}-v1`, versionNumber: 1, html: `<main id="${documentId}"><h1>${title}</h1><p>Approve the staged strategy decision with an explicit delivery risk.</p></main>`,
    status: activeDraft ? "Live" : "Draft", createdAt: NOW,
    ...(activeDraft ? { publishedAt: NOW, publishedByAccountId: IDS.phase10Owner } : {}),
  }];
  if (activeDraft) versions.push({
    id: `${documentId}-v2`, versionNumber: 2, html: `<main id="${documentId}-draft"><h1>${title} draft</h1><p>Draft follow-up.</p></main>`,
    status: "Draft", createdAt: NOW, createdByAccountId: IDS.phase10Owner,
  });
  return {
    schemaVersion: 2, documentId, workspaceId: IDS.phase10Workspace, kind: "decision_room", revision: 0,
    title, activeVersionNumber: activeDraft ? 2 : 1, versions, comments: [], verdicts: [],
    semanticArtifact: artifact, visualPlan: planVisuals(artifact), capabilities: [],
  };
}

function phase10LegacyState(): DocumentStateV2 {
  return {
    schemaVersion: 2, documentId: IDS.phase10LegacyRoom, workspaceId: IDS.phase10Workspace, kind: "legacy", revision: 0,
    title: "Phase 10 legacy room", activeVersionNumber: 1,
    versions: [{ id: "phase10-legacy-v1", versionNumber: 1, html: "<article id=\"phase10-legacy\"><h1>Phase 10 legacy room</h1><p>No semantic outcome panel belongs here.</p></article>", status: "Draft", createdAt: NOW }],
    comments: [], verdicts: [], capabilities: [],
  };
}

function fixture(): PersistedSnapshot {
  const accounts = [
    account(IDS.owner, "owner"), account(IDS.collaborator, "collaborator"),
    account(IDS.commenter, "commenter"), account(IDS.viewer, "viewer"),
    account(IDS.phase10Owner, "phase10owner"), account(IDS.phase10Collaborator, "phase10collaborator"),
    account(IDS.phase10Viewer, "phase10viewer"), account(IDS.phase10Unrelated, "phase10unrelated"),
    account(IDS.phase10Declinee, "phase10declinee"), account(IDS.phase10Expired, "phase10expired"),
    account(IDS.phase10Revoked, "phase10revoked"),
  ];
  const roomMemberships = [
    [IDS.semanticRoom, IDS.owner, "owner"], [IDS.semanticRoom, IDS.collaborator, "collaborator"],
    [IDS.semanticRoom, IDS.commenter, "commenter"], [IDS.semanticRoom, IDS.viewer, "viewer"],
    [IDS.legacyRoom, IDS.owner, "owner"], [IDS.legacyRoom, IDS.collaborator, "collaborator"],
    [IDS.legacyRoom, IDS.commenter, "commenter"], [IDS.legacyRoom, IDS.viewer, "viewer"],
    [IDS.richDemo, IDS.owner, "owner"],
  ].map(([documentId, accountId, role]) => ({ documentId, accountId, role: role as "viewer" | "commenter" | "collaborator" | "owner", createdAt: NOW }));
  const phase10Memberships = [
    [IDS.phase10InviteRoom, IDS.phase10Owner, "owner"],
    [IDS.phase10OutcomeRoom, IDS.phase10Owner, "owner"], [IDS.phase10OutcomeRoom, IDS.phase10Collaborator, "collaborator"], [IDS.phase10OutcomeRoom, IDS.phase10Viewer, "viewer"],
    [IDS.phase10LegacyRoom, IDS.phase10Owner, "owner"], [IDS.phase10LegacyRoom, IDS.phase10Collaborator, "collaborator"], [IDS.phase10LegacyRoom, IDS.phase10Viewer, "viewer"],
  ].map(([documentId, accountId, role]) => ({ documentId, accountId, role: role as "viewer" | "commenter" | "collaborator" | "owner", createdAt: NOW }));
  return {
    accounts,
    workspaces: [
      { id: IDS.workspace, name: "Phase 9 E2E workspace", ownerAccountId: IDS.owner, createdAt: NOW, updatedAt: NOW },
      { id: IDS.phase10Workspace, name: "Phase 10 E2E workspace", ownerAccountId: IDS.phase10Owner, createdAt: NOW, updatedAt: NOW },
    ],
    workspaceMemberships: [
      { workspaceId: IDS.workspace, accountId: IDS.owner, role: "owner", createdAt: NOW },
      { workspaceId: IDS.workspace, accountId: IDS.collaborator, role: "member", createdAt: NOW },
      { workspaceId: IDS.workspace, accountId: IDS.commenter, role: "member", createdAt: NOW },
      { workspaceId: IDS.workspace, accountId: IDS.viewer, role: "member", createdAt: NOW },
      { workspaceId: IDS.phase10Workspace, accountId: IDS.phase10Owner, role: "owner", createdAt: NOW },
      { workspaceId: IDS.phase10Workspace, accountId: IDS.phase10Collaborator, role: "member", createdAt: NOW },
      { workspaceId: IDS.phase10Workspace, accountId: IDS.phase10Viewer, role: "member", createdAt: NOW },
    ],
    roomMemberships: [...roomMemberships, ...phase10Memberships],
    documents: [semanticState(), legacyState(), richDemoState(),
      phase10DecisionState(IDS.phase10InviteRoom, "Phase 10 invitation room"),
      phase10DecisionState(IDS.phase10OutcomeRoom, "Phase 10 outcome room", true),
      phase10LegacyState(),
    ],
    roomInvitations: [
      { id: "phase10-preaccount-invite", documentId: IDS.phase10InviteRoom, normalizedUsername: "phase10preaccount", role: "viewer", status: "pending", invitedByAccountId: IDS.phase10Owner, createdAt: NOW, expiresAt: "2030-07-20T12:00:00.000Z" },
      { id: "phase10-decline-invite", documentId: IDS.phase10InviteRoom, normalizedUsername: "phase10declinee", role: "viewer", status: "pending", invitedByAccountId: IDS.phase10Owner, createdAt: NOW, expiresAt: "2030-07-20T12:00:00.000Z" },
      { id: "phase10-expired-invite", documentId: IDS.phase10InviteRoom, normalizedUsername: "phase10expired", role: "viewer", status: "pending", invitedByAccountId: IDS.phase10Owner, createdAt: NOW, expiresAt: "2020-07-20T12:00:00.000Z" },
      { id: "phase10-revoked-invite", documentId: IDS.phase10InviteRoom, normalizedUsername: "phase10revoked", role: "viewer", status: "revoked", invitedByAccountId: IDS.phase10Owner, createdAt: NOW, expiresAt: "2030-07-20T12:00:00.000Z" },
    ],
    decisionOutcomes: [{ documentId: IDS.phase10OutcomeRoom, status: "open", startedAt: Date.parse(NOW), firstDecidedAt: null, currentDecidedAt: null, updatedByAccountId: IDS.phase10Owner, updatedAt: NOW }],
    documentMetadata: [], auditEvents: [], agentRuns: [],
  };
}

async function main(): Promise<void> {
  const filePath = await assertE2eEnvironment();
  const repository = new JsonPersistenceRepository({ filePath, nodeEnv: process.env.NODE_ENV, concurrency: "single-process" });
  const snapshot = fixture();
  await repository.seed(snapshot);
  const checksum = createHash("sha256").update(JSON.stringify(await repository.inspectSnapshot())).digest("hex");
  const manifest = {
    kind: "phase9-e2e-seed", seededAt: new Date().toISOString(), databasePath: filePath,
    checksum, accounts: ["owner", "collaborator", "commenter", "viewer", "phase10owner", "phase10collaborator", "phase10viewer"],
    rooms: [{ id: IDS.semanticRoom, kind: "decision_room" }, { id: IDS.legacyRoom, kind: "legacy" },
      { id: IDS.phase10InviteRoom, kind: "decision_room" }, { id: IDS.phase10OutcomeRoom, kind: "decision_room" }, { id: IDS.phase10LegacyRoom, kind: "legacy" }],
    passwordHint: "phase9-e2e-password",
  };
  const outputDir = path.resolve(process.env.E2E_OUTPUT_DIR!);
  const manifestPath = process.env.E2E_MANIFEST_PATH && path.isAbsolute(process.env.E2E_MANIFEST_PATH)
    ? path.resolve(process.env.E2E_MANIFEST_PATH) : path.join(outputDir, "phase9-e2e-manifest.json");
  if (!manifestPath.startsWith(`${outputDir}${path.sep}`)) throw new Error("Refusing E2E seed: manifest must be under E2E_OUTPUT_DIR");
  await mkdir(path.dirname(manifestPath), { recursive: true });
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
  process.stdout.write(`${JSON.stringify({ seeded: true, manifestPath, checksum })}\n`);
}

void main();
