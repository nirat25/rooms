import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

type Mode = "--table-canary" | "--verify-rollback";
type Role = "viewer" | "commenter" | "collaborator";
type Identity = { username: string; password: string; accountId: string };
type HttpResponse = { status: number; headers: ReadonlyMap<string, string>; body: string };
type CanaryState = {
  schemaVersion: 1;
  deployment: string;
  owner: Identity;
  collaborator: Identity;
  revokedViewer: Identity;
  semanticDocumentId: string;
  legacyDocumentId: string;
  semanticTitle: string;
  legacyTitle: string;
  finalRevision: number;
};

const mode = process.argv[2] as Mode | undefined;
const deployment = process.env.PHASE10_CANARY_URL?.replace(/\/$/, "");
const statePath = process.env.PHASE10_CANARY_STATE_PATH;
const evidencePath = process.env.PHASE10_CANARY_EVIDENCE_PATH;

function isInsideTemp(candidate: string): boolean {
  const relative = path.relative(path.resolve(tmpdir()), path.resolve(candidate));
  return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

export function requiredConfiguration(): void {
  if (mode !== "--table-canary" && mode !== "--verify-rollback") {
    throw new Error("Usage: phase10-hosted-canary.ts --table-canary|--verify-rollback");
  }
  if (!deployment || !/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(deployment)) {
    throw new Error("PHASE10_CANARY_URL must be an explicit HTTPS vercel.app deployment URL");
  }
  for (const [name, candidate] of [["PHASE10_CANARY_STATE_PATH", statePath], ["PHASE10_CANARY_EVIDENCE_PATH", evidencePath]] as const) {
    if (!candidate || !path.isAbsolute(candidate) || !isInsideTemp(candidate)) {
      throw new Error(`${name} must be an absolute file path inside the system temporary directory`);
    }
  }
  if (path.resolve(statePath!) === path.resolve(evidencePath!)) throw new Error("state and evidence paths must be different files");
}

function lastHttpStatus(rawHeaders: string): number {
  const status = Number([...rawHeaders.matchAll(/^HTTP\/\S+\s+(\d{3})/gm)].at(-1)?.[1]);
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

  async request(requestPath: string, options: {
    method?: string;
    json?: unknown;
    form?: URLSearchParams;
    headers?: Readonly<Record<string, string>>;
  } = {}): Promise<HttpResponse> {
    if (!requestPath.startsWith("/")) throw new Error("Canary request paths must be deployment-relative");
    this.requestNumber += 1;
    const headerPath = path.join(this.temporaryDirectory, `headers-${this.requestNumber}.txt`);
    const bodyPath = path.join(this.temporaryDirectory, `body-${this.requestNumber}.txt`);
    const arguments_ = [
      "vercel", "curl", requestPath, "--deployment", deployment!, "--yes", "--",
      "--silent", "--show-error", "--cookie-jar", this.cookieJar, "--cookie", this.cookieJar,
      "--dump-header", headerPath, "--output", bodyPath,
    ];
    if (options.method) arguments_.push("--request", options.method);
    for (const [name, value] of Object.entries(options.headers ?? {})) arguments_.push("--header", `${name}: ${value}`);
    if (options.json !== undefined) {
      arguments_.push("--header", "Content-Type: application/json", "--data-binary", JSON.stringify(options.json));
    } else if (options.form) {
      arguments_.push("--header", "Content-Type: application/x-www-form-urlencoded", "--data-binary", options.form.toString());
    }
    const result = spawnSync("npx", arguments_, { cwd: path.resolve(process.cwd(), ".."), encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`Vercel curl failed with exit ${result.status ?? "unknown"}`);
    const [rawHeaders, body] = await Promise.all([readFile(headerPath, "utf8"), readFile(bodyPath, "utf8")]);
    return { status: lastHttpStatus(rawHeaders), headers: responseHeaders(rawHeaders), body };
  }
}

function parseJson<T>(response: HttpResponse): T {
  try { return JSON.parse(response.body) as T; }
  catch { throw new Error(`Expected a JSON response for HTTP ${response.status}`); }
}

function expectStatus(response: HttpResponse, expected: number, label: string): void {
  if (response.status !== expected) throw new Error(`${label}: expected HTTP ${expected}, received ${response.status}`);
}

function expectNoStore(response: HttpResponse, label: string): void {
  if (!response.headers.get("cache-control")?.includes("no-store")) throw new Error(`${label}: missing no-store`);
}

function expectNosniff(response: HttpResponse, label: string): void {
  if (response.headers.get("x-content-type-options") !== "nosniff") throw new Error(`${label}: missing nosniff`);
}

const FORBIDDEN_PRIVACY_KEYS = new Set([
  "viewedat", "openedat", "readat", "dwelltime", "dwelltimems", "presence", "scrollposition",
  "lastseen", "lastseenat", "readreceipt", "engagementscore", "chasescore",
]);

function assertPrivacySafe(value: unknown, label: string): void {
  if (Array.isArray(value)) return value.forEach((item) => assertPrivacySafe(item, label));
  if (!value || typeof value !== "object") return;
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    const normalized = key.replace(/[_-]/g, "").toLowerCase();
    if (FORBIDDEN_PRIVACY_KEYS.has(normalized)) throw new Error(`${label}: forbidden privacy field ${key}`);
    assertPrivacySafe(nested, label);
  }
}

async function authenticate(session: VercelSession, identity: Pick<Identity, "username" | "password">): Promise<string> {
  const csrf = await session.request("/api/auth/csrf");
  expectStatus(csrf, 200, "csrf");
  const csrfToken = parseJson<{ csrfToken: string }>(csrf).csrfToken;
  const login = await session.request("/api/auth/callback/credentials", {
    method: "POST",
    form: new URLSearchParams({ csrfToken, username: identity.username, password: identity.password, callbackUrl: deployment!, json: "true" }),
  });
  expectStatus(login, 200, "credential login");
  const authenticated = await session.request("/api/auth/session");
  expectStatus(authenticated, 200, "authenticated session");
  const accountId = parseJson<{ user?: { accountId?: string } }>(authenticated).user?.accountId;
  if (!accountId) throw new Error("Authenticated session is missing immutable accountId");
  return accountId;
}

async function signUpAndIn(session: VercelSession, username: string, password: string): Promise<Identity> {
  const signup = await session.request("/api/auth/signup", { method: "POST", json: { username, password } });
  expectStatus(signup, 201, "signup");
  const accountId = parseJson<{ user: { accountId: string } }>(signup).user.accountId;
  if (await authenticate(session, { username, password }) !== accountId) throw new Error("Signup/session subject mismatch");
  return { username, password, accountId };
}

async function signIn(session: VercelSession, identity: Identity): Promise<void> {
  if (await authenticate(session, identity) !== identity.accountId) throw new Error("Restored session subject mismatch");
}

async function readRoom(session: VercelSession, documentId: string): Promise<any> {
  const response = await session.request(`/api/collab?documentId=${encodeURIComponent(documentId)}`);
  expectStatus(response, 200, "room read");
  expectNoStore(response, "room read");
  return parseJson<any>(response);
}

async function runCommand(session: VercelSession, documentId: string, command: string, fields: Record<string, unknown> = {}): Promise<any> {
  const current = await readRoom(session, documentId);
  const response = await session.request("/api/collab/commands", {
    method: "POST", json: { documentId, command, expectedRevision: current.revision, ...fields },
  });
  expectStatus(response, 200, command);
  return parseJson<any>(response);
}

async function createInvitation(owner: VercelSession, documentId: string, username: string, role: Role): Promise<{ id: string; revision: number }> {
  const current = await readRoom(owner, documentId);
  const response = await owner.request("/api/team/invite", {
    method: "POST", json: { documentId, expectedRevision: current.revision, username, role },
  });
  expectStatus(response, 201, `create ${role} invitation`);
  const payload = parseJson<{ invitation: { id: string }; revision: number }>(response);
  return { id: payload.invitation.id, revision: payload.revision };
}

async function inbox(session: VercelSession): Promise<any[]> {
  const response = await session.request("/api/invitations");
  expectStatus(response, 200, "invitation inbox");
  expectNoStore(response, "invitation inbox");
  const payload = parseJson<{ invitations: any[] }>(response);
  assertPrivacySafe(payload, "invitation inbox");
  return payload.invitations;
}

async function acceptInvitation(session: VercelSession, invitation: { id: string; revision: number }): Promise<void> {
  const response = await session.request(`/api/invitations/${encodeURIComponent(invitation.id)}/accept`, {
    method: "PUT", json: { expectedRevision: invitation.revision },
  });
  expectStatus(response, 200, "accept invitation");
}

function parseNdjson(response: HttpResponse): any[] {
  const lines = response.body.split(/\r?\n/).filter((line) => line.trim() !== "");
  return lines.map((line) => {
    try { return JSON.parse(line) as unknown; }
    catch { throw new Error("Conversion stream contained invalid NDJSON"); }
  });
}

async function writeEvidence(evidence: Record<string, unknown>): Promise<void> {
  await mkdir(path.dirname(evidencePath!), { recursive: true });
  await writeFile(evidencePath!, `${JSON.stringify({ schemaVersion: 1, deployment, ...evidence }, null, 2)}\n`, { mode: 0o600 });
}

async function runTableCanary(temporaryDirectory: string): Promise<void> {
  const suffix = `${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
  const password = `P10-${randomBytes(24).toString("base64url")}`;
  const names = ["owner", "reviewer", "collaborator", "commenter", "declinee", "anonymous"] as const;
  const directories = Object.fromEntries(names.map((name) => [name, path.join(temporaryDirectory, name)])) as Record<typeof names[number], string>;
  await Promise.all(Object.values(directories).map((directory) => mkdir(directory, { recursive: true })));
  const sessions = Object.fromEntries(names.map((name) => [name, new VercelSession(directories[name])])) as Record<typeof names[number], VercelSession>;

  expectStatus(await sessions.anonymous.request("/api/invitations"), 401, "anonymous inbox denial");
  expectStatus(await sessions.anonymous.request("/api/collab/outcomes?documentId=missing"), 401, "anonymous outcome denial");
  const owner = await signUpAndIn(sessions.owner, `phase10-owner-${suffix}`, password);
  const workspaceResponse = await sessions.owner.request("/api/collab/workspaces", { method: "POST", json: { name: `Phase 10 canary ${suffix}` } });
  expectStatus(workspaceResponse, 201, "workspace create");
  const workspaceId = parseJson<{ id: string }>(workspaceResponse).id;

  const beforeConversion = parseJson<{ documents: any[] }>(await sessions.owner.request(`/api/collab/documents?workspaceId=${encodeURIComponent(workspaceId)}`)).documents.length;
  const converted = await sessions.owner.request(`/api/collab/convert?workspaceId=${encodeURIComponent(workspaceId)}`, {
    method: "POST",
    headers: { Accept: "application/x-ndjson" },
    json: { fileName: `phase10-${suffix}.html`, gdocHtml: "<h1>Launch decision</h1><p>Decide whether to proceed. Risk: adoption may be slow. Action: run a controlled pilot.</p>" },
  });
  expectStatus(converted, 200, "NDJSON conversion");
  expectNoStore(converted, "NDJSON conversion");
  expectNosniff(converted, "NDJSON conversion");
  if (!converted.headers.get("content-type")?.includes("application/x-ndjson")) throw new Error("Conversion did not stream NDJSON");
  const events = parseNdjson(converted);
  let sequence = 0;
  for (const event of events) {
    if (!Number.isInteger(event.sequence) || event.sequence <= sequence) throw new Error("Conversion sequences are not strictly increasing");
    sequence = event.sequence;
  }
  const resultEnvelope = events.find((event) => event.type === "result");
  if (!resultEnvelope?.result?.success || resultEnvelope.result.result?.roomKind !== "decision_room") {
    const safeProtocolSummary = events.map((event) => event.type === "progress"
      ? `${event.stage}:${event.state}`
      : event.type === "error"
        ? `error:${event.code}`
        : `result:${event.result?.result?.roomKind ?? "unknown"}`);
    throw new Error(`Conversion did not return a semantic result checkpoint (${safeProtocolSummary.join(",")})`);
  }
  const canonicalStages = ["reading_strategy_memo", "extracting_decisions", "mapping_tradeoffs", "finding_risks", "building_visual_decision_room"];
  const progressEvents = events.filter((event) => event.type === "progress");
  const observedStages = [...new Set(progressEvents.map((event) => event.stage))];
  if (JSON.stringify(observedStages) !== JSON.stringify(canonicalStages)
    || canonicalStages.some((stage) => !progressEvents.some((event) => event.stage === stage && (event.state === "completed" || event.state === "skipped")))) {
    throw new Error("Conversion did not report all five truthful stage boundaries in canonical order");
  }
  const convertedDraft = resultEnvelope.result;
  const counted = { decisions: 0, risks: 0, tradeoffs: 0, actions: 0 };
  for (const node of convertedDraft.semanticArtifact.nodes as Array<{ kind: string }>) {
    if (node.kind === "decision") counted.decisions += 1;
    if (node.kind === "risk") counted.risks += 1;
    if (node.kind === "tradeoff") counted.tradeoffs += 1;
    if (node.kind === "action") counted.actions += 1;
  }
  if (JSON.stringify(counted) !== JSON.stringify(convertedDraft.result.counts)) throw new Error("Conversion result counts do not match semantic findings");
  const afterConversion = parseJson<{ documents: any[] }>(await sessions.owner.request(`/api/collab/documents?workspaceId=${encodeURIComponent(workspaceId)}`)).documents.length;
  if (afterConversion !== beforeConversion) throw new Error("Conversion persisted a document before explicit confirmation");

  const semanticCreate = await sessions.owner.request("/api/collab/documents", { method: "POST", json: {
    name: "Conflicting browser title", workspaceId, html: convertedDraft.html,
    semanticArtifact: convertedDraft.semanticArtifact, visualPlan: convertedDraft.visualPlan,
  } });
  expectStatus(semanticCreate, 201, "explicit semantic create");
  const semanticDocumentId = parseJson<{ document: { id: string; name: string } }>(semanticCreate).document.id;
  const semanticTitle = convertedDraft.semanticArtifact.title as string;
  if (parseJson<{ document: { name: string } }>(semanticCreate).document.name !== semanticTitle) throw new Error("Stored semantic title trusted browser input");
  const legacyTitle = `Phase 10 legacy ${suffix}`;
  const legacyCreate = await sessions.owner.request("/api/collab/documents", { method: "POST", json: {
    name: legacyTitle, workspaceId, html: `<article><h1>${legacyTitle}</h1><p>Legacy review.</p></article>`,
  } });
  expectStatus(legacyCreate, 201, "legacy create");
  const legacyDocumentId = parseJson<{ document: { id: string } }>(legacyCreate).document.id;
  const legacyOutcome = await sessions.owner.request(`/api/collab/outcomes?documentId=${encodeURIComponent(legacyDocumentId)}`);
  expectStatus(legacyOutcome, 403, "legacy outcome absence");

  await runCommand(sessions.owner, semanticDocumentId, "publishVersion", { versionNumber: 1 });
  const firstOutcomeResponse = await sessions.owner.request(`/api/collab/outcomes?documentId=${encodeURIComponent(semanticDocumentId)}`);
  expectStatus(firstOutcomeResponse, 200, "first Live outcome");
  expectNoStore(firstOutcomeResponse, "first Live outcome");
  const firstOutcome = parseJson<any>(firstOutcomeResponse);
  if (!Number.isFinite(firstOutcome.outcome?.startedAt) || firstOutcome.outcome?.status !== "open") throw new Error("First Live did not initialize the outcome clock");
  assertPrivacySafe(firstOutcome, "outcome response");

  const reviewerUsername = `phase10-reviewer-${suffix}`;
  const reviewerInvite = await createInvitation(sessions.owner, semanticDocumentId, reviewerUsername, "viewer");
  const reviewer = await signUpAndIn(sessions.reviewer, reviewerUsername, password);
  const reviewerCards = await inbox(sessions.reviewer);
  if (reviewerCards.length !== 1 || reviewerCards[0].id !== reviewerInvite.id || reviewerCards[0].intendedRole !== "viewer") throw new Error("Pre-account reviewer invitation was not projected safely");
  await acceptInvitation(sessions.reviewer, { id: reviewerInvite.id, revision: reviewerCards[0].revision });

  const collaboratorUsername = `phase10-collaborator-${suffix}`;
  const collaboratorInvite = await createInvitation(sessions.owner, semanticDocumentId, collaboratorUsername, "collaborator");
  const collaborator = await signUpAndIn(sessions.collaborator, collaboratorUsername, password);
  await acceptInvitation(sessions.collaborator, collaboratorInvite);
  const commenterUsername = `phase10-commenter-${suffix}`;
  const commenterInvite = await createInvitation(sessions.owner, semanticDocumentId, commenterUsername, "commenter");
  await signUpAndIn(sessions.commenter, commenterUsername, password);
  await acceptInvitation(sessions.commenter, commenterInvite);

  const declineeUsername = `phase10-declinee-${suffix}`;
  await createInvitation(sessions.owner, semanticDocumentId, declineeUsername, "viewer");
  await signUpAndIn(sessions.declinee, declineeUsername, password);
  const declineCards = await inbox(sessions.declinee);
  const declined = await sessions.declinee.request(`/api/invitations/${encodeURIComponent(declineCards[0].id)}/decline`, {
    method: "PUT", json: { expectedRevision: declineCards[0].revision },
  });
  expectStatus(declined, 200, "decline invitation");
  const reinvited = await createInvitation(sessions.owner, semanticDocumentId, declineeUsername, "collaborator");
  const beforeRevoke = await readRoom(sessions.owner, semanticDocumentId);
  const revoked = await sessions.owner.request("/api/team/invite", { method: "DELETE", json: {
    documentId: semanticDocumentId, invitationId: reinvited.id, expectedRevision: beforeRevoke.revision,
  } });
  expectStatus(revoked, 200, "revoke invitation");
  if ((await inbox(sessions.declinee)).length !== 0) throw new Error("Revoked invitation remained visible");

  const viewerState = await readRoom(sessions.reviewer, semanticDocumentId);
  expectStatus(await sessions.reviewer.request("/api/collab/commands", { method: "POST", json: {
    documentId: semanticDocumentId, command: "setRiskDisposition", expectedRevision: viewerState.revision,
    semanticNodeId: convertedDraft.semanticArtifact.nodes.find((node: any) => node.kind === "risk").id, disposition: "mitigated",
  } }), 403, "viewer risk denial");
  const commenterState = await readRoom(sessions.commenter, semanticDocumentId);
  expectStatus(await sessions.commenter.request("/api/collab/commands", { method: "POST", json: {
    documentId: semanticDocumentId, command: "setRiskDisposition", expectedRevision: commenterState.revision,
    semanticNodeId: convertedDraft.semanticArtifact.nodes.find((node: any) => node.kind === "risk").id, disposition: "mitigated",
  } }), 403, "commenter risk denial");
  const collaboratorState = await readRoom(sessions.collaborator, semanticDocumentId);
  expectStatus(await sessions.collaborator.request("/api/collab/commands", { method: "POST", json: {
    documentId: semanticDocumentId, command: "markDecisionDecided", expectedRevision: collaboratorState.revision,
  } }), 403, "collaborator decide denial");
  const riskNodeId = convertedDraft.semanticArtifact.nodes.find((node: any) => node.kind === "risk").id as string;
  const risk = await runCommand(sessions.collaborator, semanticDocumentId, "setRiskDisposition", { semanticNodeId: riskNodeId, disposition: "mitigated" });
  const staleRevision = risk.revision as number;
  await runCommand(sessions.owner, semanticDocumentId, "markDecisionDecided");
  await runCommand(sessions.owner, semanticDocumentId, "markDecisionRelitigated", { reason: "new_evidence" });
  await runCommand(sessions.owner, semanticDocumentId, "markDecisionDecided");
  const stale = await sessions.owner.request("/api/collab/commands", { method: "POST", json: {
    documentId: semanticDocumentId, command: "markDecisionRelitigated", expectedRevision: staleRevision, reason: "other",
  } });
  expectStatus(stale, 409, "stale outcome command");
  if (parseJson<{ code?: string }>(stale).code !== "revision_conflict") throw new Error("Stale response omitted revision_conflict code");

  const finalOutcomeResponse = await sessions.collaborator.request(`/api/collab/outcomes?documentId=${encodeURIComponent(semanticDocumentId)}`);
  expectStatus(finalOutcomeResponse, 200, "collaborator outcome read");
  expectNoStore(finalOutcomeResponse, "collaborator outcome read");
  const finalOutcome = parseJson<any>(finalOutcomeResponse);
  assertPrivacySafe(finalOutcome, "final outcome response");
  if (finalOutcome.outcome?.status !== "decided" || finalOutcome.outcomeEvents?.filter((event: any) => event.type === "relitigated").length !== 1
    || !finalOutcome.riskDispositions?.some((item: any) => item.semanticNodeId === riskNodeId && item.disposition === "mitigated")) {
    throw new Error("Final outcome projection is incomplete");
  }

  await runCommand(sessions.owner, semanticDocumentId, "removeRoomMember", { targetAccountId: reviewer.accountId });
  expectStatus(await sessions.reviewer.request(`/api/collab?documentId=${encodeURIComponent(semanticDocumentId)}`), 403, "immediate membership revocation");
  const finalRoom = await readRoom(sessions.owner, semanticDocumentId);

  const persisted: CanaryState = {
    schemaVersion: 1, deployment: deployment!, owner, collaborator, revokedViewer: reviewer,
    semanticDocumentId, legacyDocumentId, semanticTitle, legacyTitle, finalRevision: finalRoom.revision,
  };
  await mkdir(path.dirname(statePath!), { recursive: true });
  await writeFile(statePath!, `${JSON.stringify(persisted)}\n`, { mode: 0o600 });
  const evidence = {
    operation: "phase10_hosted_table_canary", anonymousDenied: true, realSessions: 5,
    conversionStages: canonicalStages, conversionCounts: counted,
    resultBeforeCreate: true, semanticDocumentId, legacyDocumentId, invitationAcceptDeclineReinviteRevoke: true,
    roleDenials: ["viewer:risk", "commenter:risk", "collaborator:decide"], firstLiveOutcome: true,
    relitigationCount: 1, finalDecisionStatus: "decided", stale409: true, immediateRevocation: true,
    privacySchemaGuard: true, finalRevision: finalRoom.revision,
  };
  await writeEvidence(evidence);
  console.log(JSON.stringify(evidence));
}

async function verifyRollback(temporaryDirectory: string): Promise<void> {
  const state = JSON.parse(await readFile(statePath!, "utf8")) as CanaryState;
  if (state.schemaVersion !== 1 || state.deployment !== deployment) throw new Error("Canary state belongs to a different deployment");
  const ownerDirectory = path.join(temporaryDirectory, "owner");
  const collaboratorDirectory = path.join(temporaryDirectory, "collaborator");
  const viewerDirectory = path.join(temporaryDirectory, "viewer");
  await Promise.all([ownerDirectory, collaboratorDirectory, viewerDirectory].map((directory) => mkdir(directory, { recursive: true })));
  const owner = new VercelSession(ownerDirectory);
  const collaborator = new VercelSession(collaboratorDirectory);
  const revokedViewer = new VercelSession(viewerDirectory);
  await signIn(owner, state.owner);
  await signIn(collaborator, state.collaborator);
  await signIn(revokedViewer, state.revokedViewer);
  const semantic = await readRoom(owner, state.semanticDocumentId);
  const legacy = await readRoom(owner, state.legacyDocumentId);
  if (semantic.kind !== "decision_room" || semantic.title !== state.semanticTitle || semantic.revision !== state.finalRevision) throw new Error("Semantic core state did not survive rollback");
  if (legacy.kind !== "legacy" || legacy.title !== state.legacyTitle) throw new Error("Legacy core state did not survive rollback");
  await readRoom(collaborator, state.semanticDocumentId);
  expectStatus(await revokedViewer.request(`/api/collab?documentId=${encodeURIComponent(state.semanticDocumentId)}`), 403, "revocation after rollback");

  const outcomeResponse = await owner.request(`/api/collab/outcomes?documentId=${encodeURIComponent(state.semanticDocumentId)}`);
  let outcomeEndpointVisible = false;
  if (outcomeResponse.status === 200) {
    outcomeEndpointVisible = true;
    expectNoStore(outcomeResponse, "rollback outcome read");
    const outcome = parseJson<any>(outcomeResponse);
    assertPrivacySafe(outcome, "rollback outcome response");
    if (outcome.outcome?.status !== "decided" || !outcome.riskDispositions?.some((item: any) => item.disposition === "mitigated")) {
      throw new Error("Additive outcome rows were not readable after core blob rollback");
    }
  } else if (outcomeResponse.status !== 404 && outcomeResponse.status !== 405) {
    throw new Error(`Rollback outcome endpoint returned unexpected HTTP ${outcomeResponse.status}`);
  }

  const evidence = {
    operation: "phase10_hosted_blob_rollback_canary", accountSessionsRestored: true,
    semanticCoreRestored: true, legacyCoreRestored: true, directMembershipRestored: true,
    membershipRevocationPreserved: true, outcomeEndpointVisible,
    additiveOutcomeRows: outcomeEndpointVisible ? "readable" : "retained_by_additive_migration_but_hidden_by_pre_phase10_app",
    noCleanupPerformed: true,
  };
  await writeEvidence(evidence);
  console.log(JSON.stringify(evidence));
}

async function main(): Promise<void> {
  requiredConfiguration();
  const temporaryDirectory = await mkdtemp(path.join(tmpdir(), "viscollab-phase10-canary-"));
  try {
    if (mode === "--table-canary") await runTableCanary(temporaryDirectory);
    else await verifyRollback(temporaryDirectory);
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Phase 10 hosted canary failed");
  process.exitCode = 1;
});
