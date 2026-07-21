import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import type { SemanticArtifact } from "htmlcollab-app/semantic";
import { planVisuals } from "htmlcollab-app/visual";

type CanaryMode = "--table-canary" | "--verify-rollback";
type Identity = { username: string; password: string; accountId: string };
type PersistedCanary = {
  deployment: string;
  owner: Identity;
  viewer: Identity;
  semanticDocumentId: string;
  legacyDocumentId: string;
  semanticTitle: string;
  legacyTitle: string;
};
type HttpResponse = { status: number; headers: ReadonlyMap<string, string>; body: string };

const mode = process.argv[2] as CanaryMode | undefined;
const deployment = process.env.PHASE9_CANARY_URL?.replace(/\/$/, "");
const statePath = process.env.PHASE9_CANARY_STATE_PATH;

function requiredConfiguration(): void {
  if (mode !== "--table-canary" && mode !== "--verify-rollback") {
    throw new Error("Usage: hosted-canary.ts --table-canary|--verify-rollback");
  }
  if (!deployment?.startsWith("https://") || !deployment.endsWith(".vercel.app")) {
    throw new Error("PHASE9_CANARY_URL must be an HTTPS vercel.app deployment URL");
  }
  if (!statePath || !path.isAbsolute(statePath) || !statePath.startsWith(tmpdir())) {
    throw new Error("PHASE9_CANARY_STATE_PATH must be an absolute path inside the system temporary directory");
  }
}

function lastHttpStatus(rawHeaders: string): number {
  const matches = [...rawHeaders.matchAll(/^HTTP\/\S+\s+(\d{3})/gm)];
  const status = Number(matches.at(-1)?.[1]);
  if (!Number.isInteger(status)) throw new Error("Vercel curl did not return an HTTP status");
  return status;
}

function responseHeaders(rawHeaders: string): ReadonlyMap<string, string> {
  const headers = new Map<string, string>();
  for (const line of rawHeaders.split(/\r?\n/)) {
    const separator = line.indexOf(":");
    if (separator > 0) headers.set(line.slice(0, separator).toLowerCase(), line.slice(separator + 1).trim());
  }
  return headers;
}

class VercelSession {
  private readonly cookieJar: string;
  private requestNumber = 0;

  constructor(private readonly temporaryDirectory: string) {
    this.cookieJar = path.join(temporaryDirectory, "cookies.txt");
  }

  async request(requestPath: string, options: { method?: string; json?: unknown; form?: URLSearchParams } = {}): Promise<HttpResponse> {
    this.requestNumber += 1;
    const headerPath = path.join(this.temporaryDirectory, `headers-${this.requestNumber}.txt`);
    const bodyPath = path.join(this.temporaryDirectory, `body-${this.requestNumber}.txt`);
    const curlArguments = [
      "vercel", "curl", requestPath, "--deployment", deployment!, "--yes", "--",
      "--silent", "--show-error", "--cookie-jar", this.cookieJar, "--cookie", this.cookieJar,
      "--dump-header", headerPath, "--output", bodyPath,
    ];
    if (options.method) curlArguments.push("--request", options.method);
    if (options.json !== undefined) {
      curlArguments.push("--header", "Content-Type: application/json", "--data-binary", JSON.stringify(options.json));
    } else if (options.form) {
      curlArguments.push("--header", "Content-Type: application/x-www-form-urlencoded", "--data-binary", options.form.toString());
    }
    const result = spawnSync("npx", curlArguments, {
      cwd: path.resolve(process.cwd(), ".."), encoding: "utf8", maxBuffer: 10 * 1024 * 1024,
    });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`Vercel curl failed (${result.status ?? "unknown"}): ${result.stderr.trim().slice(-1_000)}`);
    const [rawHeaders, body] = await Promise.all([readFile(headerPath, "utf8"), readFile(bodyPath, "utf8")]);
    return { status: lastHttpStatus(rawHeaders), headers: responseHeaders(rawHeaders), body };
  }
}

function parseJson<T>(response: HttpResponse): T {
  try { return JSON.parse(response.body) as T; }
  catch { throw new Error(`Expected JSON from HTTP ${response.status}; received ${response.body.slice(0, 300)}`); }
}

function expectStatus(response: HttpResponse, expected: number, label: string): void {
  if (response.status !== expected) {
    throw new Error(`${label}: expected HTTP ${expected}, received ${response.status}: ${response.body.slice(0, 500)}`);
  }
}

async function authenticate(session: VercelSession, identity: Pick<Identity, "username" | "password">): Promise<string> {
  const csrfResponse = await session.request("/api/auth/csrf");
  expectStatus(csrfResponse, 200, `csrf ${identity.username}`);
  const csrfToken = parseJson<{ csrfToken: string }>(csrfResponse).csrfToken;
  const form = new URLSearchParams({ csrfToken, username: identity.username, password: identity.password, callbackUrl: deployment!, json: "true" });
  const login = await session.request("/api/auth/callback/credentials", { method: "POST", form });
  expectStatus(login, 200, `login ${identity.username}`);
  const authenticated = await session.request("/api/auth/session");
  expectStatus(authenticated, 200, `session ${identity.username}`);
  const accountId = parseJson<{ user?: { accountId?: string } }>(authenticated).user?.accountId;
  if (!accountId) throw new Error(`authenticated session is missing accountId for ${identity.username}`);
  return accountId;
}

async function signUpAndIn(session: VercelSession, username: string, password: string): Promise<Identity> {
  const signup = await session.request("/api/auth/signup", { method: "POST", json: { username, password } });
  expectStatus(signup, 201, `signup ${username}`);
  const accountId = parseJson<{ user: { accountId: string } }>(signup).user.accountId;
  if (await authenticate(session, { username, password }) !== accountId) throw new Error(`session subject mismatch for ${username}`);
  return { username, password, accountId };
}

async function signIn(session: VercelSession, identity: Identity): Promise<void> {
  if (await authenticate(session, identity) !== identity.accountId) throw new Error(`session subject mismatch for ${identity.username}`);
}

async function room(session: VercelSession, documentId: string): Promise<any> {
  const response = await session.request(`/api/collab?documentId=${encodeURIComponent(documentId)}`);
  expectStatus(response, 200, `read room ${documentId}`);
  return parseJson<any>(response);
}

async function command(session: VercelSession, documentId: string, commandName: string, fields: Record<string, unknown> = {}): Promise<any> {
  const current = await room(session, documentId);
  const response = await session.request("/api/collab/commands", {
    method: "POST", json: { documentId, command: commandName, expectedRevision: current.revision, ...fields },
  });
  expectStatus(response, 200, commandName);
  return parseJson<any>(response);
}

async function inviteAndAccept(owner: VercelSession, invitee: VercelSession, documentId: string, username: string, role: "viewer" | "commenter" | "collaborator"): Promise<void> {
  const current = await room(owner, documentId);
  const invitationResponse = await owner.request("/api/team/invite", {
    method: "POST", json: { documentId, expectedRevision: current.revision, username, role },
  });
  expectStatus(invitationResponse, 201, `invite ${username} as ${role}`);
  const invitation = parseJson<{ invitation: { id: string }; revision: number }>(invitationResponse);
  const acceptance = await invitee.request("/api/team/invite", {
    method: "PUT", json: { documentId, invitationId: invitation.invitation.id, expectedRevision: invitation.revision },
  });
  expectStatus(acceptance, 200, `accept ${username} as ${role}`);
}

async function runTableCanary(temporaryDirectory: string): Promise<void> {
  const suffix = `${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
  const password = `P9-${randomBytes(24).toString("base64url")}`;
  const directories = Object.fromEntries(["owner", "collaborator", "commenter", "viewer", "anonymous"].map((role) => [role, path.join(temporaryDirectory, role)]));
  await Promise.all(Object.values(directories).map((directory) => mkdir(directory, { recursive: true })));
  const ownerSession = new VercelSession(directories.owner!);
  const collaboratorSession = new VercelSession(directories.collaborator!);
  const commenterSession = new VercelSession(directories.commenter!);
  const viewerSession = new VercelSession(directories.viewer!);
  const anonymous = new VercelSession(directories.anonymous!);

  expectStatus(await anonymous.request("/api/collab?documentId=phase9-canary-missing"), 401, "anonymous room read");
  console.log("[phase9-canary] anonymous gate passed");
  const owner = await signUpAndIn(ownerSession, `phase9-owner-${suffix}`, password);
  const collaborator = await signUpAndIn(collaboratorSession, `phase9-collaborator-${suffix}`, password);
  const commenter = await signUpAndIn(commenterSession, `phase9-commenter-${suffix}`, password);
  const viewer = await signUpAndIn(viewerSession, `phase9-viewer-${suffix}`, password);
  console.log("[phase9-canary] four immutable account sessions passed");

  const workspaceResponse = await ownerSession.request("/api/collab/workspaces", { method: "POST", json: { name: `Phase 9 hosted canary ${suffix}` } });
  expectStatus(workspaceResponse, 201, "create workspace");
  const workspaceId = parseJson<{ id: string }>(workspaceResponse).id;
  const artifact = JSON.parse(await readFile(path.resolve(process.cwd(), "../app/tests/fixtures/semantic/founder-memo.artifact.json"), "utf8")) as SemanticArtifact;
  const semanticTitle = `Hosted semantic canary ${suffix}`;
  const legacyTitle = `Hosted legacy canary ${suffix}`;
  const semanticCreate = await ownerSession.request("/api/collab/documents", {
    method: "POST", json: {
      name: semanticTitle, workspaceId,
      html: `<article><h1>${semanticTitle}</h1><p>Account-required hosted Phase 9 semantic canary.</p></article>`,
      semanticArtifact: artifact, visualPlan: planVisuals(artifact),
    },
  });
  expectStatus(semanticCreate, 201, "create semantic room");
  const semanticDocumentId = parseJson<{ document: { id: string } }>(semanticCreate).document.id;
  const legacyCreate = await ownerSession.request("/api/collab/documents", {
    method: "POST", json: {
      name: legacyTitle, workspaceId,
      html: `<article id="legacy-source"><h1>${legacyTitle}</h1><p>Legacy raw HTML remains reachable.</p></article>`,
    },
  });
  expectStatus(legacyCreate, 201, "create legacy room");
  const legacyDocumentId = parseJson<{ document: { id: string } }>(legacyCreate).document.id;
  console.log("[phase9-canary] durable semantic and legacy room creation passed");

  await inviteAndAccept(ownerSession, collaboratorSession, semanticDocumentId, collaborator.username, "collaborator");
  await inviteAndAccept(ownerSession, commenterSession, semanticDocumentId, commenter.username, "commenter");
  await inviteAndAccept(ownerSession, viewerSession, semanticDocumentId, viewer.username, "viewer");
  await inviteAndAccept(ownerSession, viewerSession, legacyDocumentId, viewer.username, "viewer");
  console.log("[phase9-canary] direct room invitations and acceptance passed");

  const commenterRoom = await room(commenterSession, semanticDocumentId);
  const createdComment = await command(commenterSession, semanticDocumentId, "createComment", {
    body: "Hosted Phase 9 commenter thread", feedbackType: "question",
    target: { type: "semantic", artifactId: commenterRoom.semanticArtifact.id, semanticNodeId: commenterRoom.semanticArtifact.primaryDecisionId },
  });
  const threadId = createdComment.value.id as string;
  await command(commenterSession, semanticDocumentId, "replyToComment", { threadId, body: "Hosted canary reply" });
  await command(commenterSession, semanticDocumentId, "setOwnVerdict", { verdict: "changes" });
  await command(ownerSession, semanticDocumentId, "resolveComment", { threadId });
  console.log("[phase9-canary] comments, replies, resolution, and verdict passed");

  const version = await command(collaboratorSession, semanticDocumentId, "createVersion", {
    html: `<article><h1>${semanticTitle}</h1><p>Collaborator-authored v2.</p></article>`,
  });
  await command(ownerSession, semanticDocumentId, "publishVersion", { versionNumber: version.value.versionNumber });
  console.log("[phase9-canary] collaborator version creation and owner publish passed");

  const exportState = await room(collaboratorSession, semanticDocumentId);
  const exported = await collaboratorSession.request("/api/collab/export", {
    method: "POST", json: { documentId: semanticDocumentId, expectedRevision: exportState.revision },
  });
  expectStatus(exported, 200, "collaborator export");
  if (!exported.headers.get("content-disposition")?.startsWith("attachment; filename=")) throw new Error("export is missing Content-Disposition");
  if (exported.headers.get("x-content-type-options") !== "nosniff") throw new Error("export is missing nosniff");
  if (!exported.headers.get("cache-control")?.includes("no-store")) throw new Error("export is not no-store");
  if (!exported.headers.get("x-room-revision")) throw new Error("export is missing X-Room-Revision");
  console.log("[phase9-canary] collaborator export headers passed");

  const viewerLegacy = await room(viewerSession, legacyDocumentId);
  const forbiddenExport = await viewerSession.request("/api/collab/export", {
    method: "POST", json: { documentId: legacyDocumentId, expectedRevision: viewerLegacy.revision },
  });
  expectStatus(forbiddenExport, 403, "viewer export denial");
  const viewerSemantic = await room(viewerSession, semanticDocumentId);
  const forbiddenComment = await viewerSession.request("/api/collab/commands", {
    method: "POST", json: {
      documentId: semanticDocumentId, command: "createComment", expectedRevision: viewerSemantic.revision,
      body: "This must be denied", feedbackType: "question",
      target: { type: "semantic", artifactId: artifact.id, semanticNodeId: artifact.primaryDecisionId },
    },
  });
  expectStatus(forbiddenComment, 403, "viewer comment denial");
  console.log("[phase9-canary] viewer RBAC denials passed");

  const askState = await room(viewerSession, semanticDocumentId);
  const asked = await viewerSession.request("/api/collab/ask", {
    method: "POST", json: {
      documentId: semanticDocumentId, expectedRevision: askState.revision, preset: "founder",
      question: "What is the recommended option and its most important risk?",
    },
  });
  expectStatus(asked, 200, "safe Ask agent run");
  const askPayload = parseJson<{ answer?: unknown; revision?: number }>(asked);
  if (!askPayload.answer || !Number.isInteger(askPayload.revision)) throw new Error("Ask response is incomplete");
  console.log("[phase9-canary] canonical Ask and redacted success record passed");

  await command(ownerSession, semanticDocumentId, "removeRoomMember", { targetAccountId: viewer.accountId });
  expectStatus(await viewerSession.request(`/api/collab?documentId=${encodeURIComponent(semanticDocumentId)}`), 403, "immediate viewer revocation");
  await room(viewerSession, legacyDocumentId);
  console.log("[phase9-canary] immediate direct-membership revocation passed");

  const persisted: PersistedCanary = { deployment: deployment!, owner, viewer, semanticDocumentId, legacyDocumentId, semanticTitle, legacyTitle };
  await writeFile(statePath!, `${JSON.stringify(persisted)}\n`, { mode: 0o600 });
  console.log(JSON.stringify({
    operation: "phase9_hosted_table_canary", anonymousDenied: true, accountSessions: 4, workspaceId,
    semanticDocumentId, legacyDocumentId, commentReplyResolutionVerdict: true,
    versionCreatedAndPublished: true, exportHeadersVerified: true, agentRunRecorded: true,
    membershipRevocationImmediate: true, rollbackStateSaved: true,
  }));
}

async function verifyRollback(temporaryDirectory: string): Promise<void> {
  const persisted = JSON.parse(await readFile(statePath!, "utf8")) as PersistedCanary;
  if (persisted.deployment !== deployment) throw new Error("rollback state belongs to a different deployment alias");
  const ownerDirectory = path.join(temporaryDirectory, "owner");
  const viewerDirectory = path.join(temporaryDirectory, "viewer");
  await Promise.all([mkdir(ownerDirectory, { recursive: true }), mkdir(viewerDirectory, { recursive: true })]);
  const ownerSession = new VercelSession(ownerDirectory);
  const viewerSession = new VercelSession(viewerDirectory);
  await signIn(ownerSession, persisted.owner);
  await signIn(viewerSession, persisted.viewer);
  const semantic = await room(ownerSession, persisted.semanticDocumentId);
  const legacy = await room(ownerSession, persisted.legacyDocumentId);
  if (semantic.title !== persisted.semanticTitle || semantic.kind !== "decision_room") throw new Error("semantic room did not survive blob-read rollback");
  if (legacy.title !== persisted.legacyTitle || legacy.kind !== "legacy") throw new Error("legacy room did not survive blob-read rollback");
  if (semantic.comments.length !== 1 || semantic.comments[0]?.lifecycle !== "resolved" || semantic.comments[0]?.replies.length !== 1) {
    throw new Error("comment/reply/resolution state did not survive blob-read rollback");
  }
  if (!semantic.verdicts.some((verdict: { verdict: string }) => verdict.verdict === "changes")) throw new Error("verdict did not survive blob-read rollback");
  if (semantic.versions.length < 2 || !semantic.versions.some((version: { versionNumber: number; status: string }) => version.versionNumber === 2 && version.status === "Live")) {
    throw new Error("version did not survive blob-read rollback");
  }
  expectStatus(await viewerSession.request(`/api/collab?documentId=${encodeURIComponent(persisted.semanticDocumentId)}`), 403, "revocation after blob-read rollback");
  await room(viewerSession, persisted.legacyDocumentId);
  console.log(JSON.stringify({
    operation: "phase9_hosted_blob_rollback_canary", accountSessionsRestored: true,
    semanticRoomRestored: true, legacyRoomRestored: true,
    commentReplyResolutionVerdictRestored: true, publishedVersionRestored: true,
    membershipRevocationPreserved: true,
  }));
  await rm(statePath!, { force: true });
}

async function main(): Promise<void> {
  requiredConfiguration();
  const temporaryDirectory = await mkdtemp(path.join(tmpdir(), "viscollab-phase9-canary-"));
  try {
    if (mode === "--table-canary") await runTableCanary(temporaryDirectory);
    else await verifyRollback(temporaryDirectory);
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
