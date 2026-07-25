import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";

const PASSWORD = "phase9-e2e-password";
const E2E_ENABLED = process.env.E2E_MODE === "true" && Boolean(process.env.E2E_OUTPUT_DIR) && Boolean(process.env.COLLAB_JSON_DB_PATH);
const WORKSPACE = "20000000-0000-4000-8000-000000000010";
const INVITE_ROOM = "20000000-0000-4000-8000-000000000020";
const OUTCOME_ROOM = "20000000-0000-4000-8000-000000000021";
const LEGACY_ROOM = "20000000-0000-4000-8000-000000000022";
const COLLABORATOR_ACCOUNT = "20000000-0000-4000-8000-000000000002";
const PREACCOUNT_INVITATION = "phase10-preaccount-invite";
const EXPIRED_INVITATION = "phase10-expired-invite";
const REVOKED_INVITATION = "phase10-revoked-invite";

async function skipUnrelatedOnboardingTour(page: Page) {
  // This suite covers invitation and outcome behavior, not the existing
  // first-run tour. Completing the ordinary client-side tour preference keeps
  // its navigation scrim from obscuring every other modal in this focused run.
  await page.addInitScript(() => localStorage.setItem("onboarding_tour_completed", "true"));
}

async function signIn(page: Page, username: string) {
  await skipUnrelatedOnboardingTour(page);
  await page.goto("/");
  await page.locator('[data-testid="login-token-input"]').fill(username);
  await page.locator("#signin-password").fill(PASSWORD);
  await page.getByTestId("login-submit-button").click();
  await expect(page.locator("header")).toContainText(username, { timeout: 10_000 });
}

async function signUp(page: Page, username: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign Up" }).click();
  await page.locator("#signup-username").fill(username);
  await page.locator("#signup-password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create Account" }).click();
  await expect(page.locator("header")).toContainText(username, { timeout: 10_000 });
}

async function signOut(page: Page) {
  await page.context().clearCookies();
  await page.goto("/");
  await expect(page.locator('[data-testid="login-token-input"]')).toBeVisible();
}

async function openRoom(page: Page, title: string) {
  // The workspace nav is a persistent sidebar on desktop and a drawer on mobile;
  // only click the explorer toggle when it is actually shown (mobile/narrow).
  const explorer = page.getByTitle("Open Workspace Explorer");
  if (await explorer.isVisible().catch(() => false)) await explorer.click();
  await page.locator("#tour-sidebar").getByText(title, { exact: true }).click();
}

async function roomState(context: BrowserContext, documentId: string) {
  const response = await context.request.get(`/api/collab?documentId=${documentId}`);
  expect(response.ok()).toBeTruthy();
  return response.json() as Promise<{ revision: number; activeVersionNumber: number; semanticArtifact?: { nodes: Array<{ id: string; kind: string }> } }>;
}

test.describe("Phase 10 account-gated launch loop", () => {
  test.skip(!E2E_ENABLED, "Run `npm run e2e:seed` with E2E_MODE=true plus explicit temporary E2E_OUTPUT_DIR and COLLAB_JSON_DB_PATH first.");
  test.describe.configure({ mode: "serial" });

  test("a real pre-account signup sees and accepts only its username invitation", async ({ page, context }) => {
    await signUp(page, "phase10preaccount");
    const inbox = page.getByRole("dialog", { name: "Your invitations" });
    await expect(inbox).toBeVisible();
    await expect(inbox).toContainText("Phase 10 invitation room");
    await inbox.getByRole("button", { name: "Accept invitation" }).click();
    await expect(inbox).toBeHidden();
    await expect(page.getByText("Phase 10 invitation room", { exact: true }).first()).toBeVisible();
    expect((await roomState(context, INVITE_ROOM)).revision).toBeGreaterThanOrEqual(1);
  });

  test("unrelated, declined, expired, and revoked accounts never receive room access", async ({ page, context }) => {
    await signIn(page, "phase10unrelated");
    await page.getByTestId("invitation-inbox-button").click();
    await expect(page.getByRole("dialog", { name: "Your invitations" })).toContainText("No pending invitations");
    const unrelatedAccept = await context.request.put(`/api/invitations/${PREACCOUNT_INVITATION}/accept`, { data: { expectedRevision: 1 } });
    expect(unrelatedAccept.status()).toBe(403);

    await signOut(page);
    await signIn(page, "phase10declinee");
    const declineInbox = page.getByRole("dialog", { name: "Your invitations" });
    await expect(declineInbox).toContainText("Phase 10 invitation room");
    await declineInbox.getByRole("button", { name: "Decline" }).click();
    await expect(declineInbox).toContainText("No pending invitations");
    expect((await context.request.get(`/api/collab?documentId=${INVITE_ROOM}`)).status()).toBe(403);

    await signOut(page);
    await signIn(page, "phase10expired");
    const expiredAccept = await context.request.put(`/api/invitations/${EXPIRED_INVITATION}/accept`, { data: { expectedRevision: 2 } });
    expect(expiredAccept.status()).toBe(403);
    await expect(page.getByTestId("invitation-inbox-button")).toBeVisible();

    await signOut(page);
    await signIn(page, "phase10revoked");
    const revokedAccept = await context.request.put(`/api/invitations/${REVOKED_INVITATION}/accept`, { data: { expectedRevision: 2 } });
    expect(revokedAccept.status()).toBe(403);
  });

  test("streamed mock conversion has real ordered stages and a result before persistence", async ({ page, context }) => {
    await signIn(page, "phase10owner");
    const before = await context.request.get(`/api/collab/documents?workspaceId=${WORKSPACE}`);
    const beforeDocuments = await before.json() as { documents: unknown[] };
    const streamed = await context.request.post(`/api/collab/convert?workspaceId=${WORKSPACE}`, {
      headers: { Accept: "application/x-ndjson", "Content-Type": "application/json" },
      data: { gdocHtml: "<h1>Phase 10 streamed decision</h1><p>Approve the staged release.</p>" },
    });
    expect(streamed.ok()).toBeTruthy();
    expect(streamed.headers()["content-type"]).toContain("application/x-ndjson");
    const events = (await streamed.text()).trim().split("\n").map((line) => JSON.parse(line) as Record<string, unknown>);
    const progress = events.filter((event) => event.type === "progress").map((event) => `${event.stage}:${event.state}`);
    expect(progress).toEqual([
      "reading_strategy_memo:started", "reading_strategy_memo:completed",
      "extracting_decisions:started", "extracting_decisions:completed",
      "mapping_tradeoffs:started", "mapping_tradeoffs:completed",
      "finding_risks:started", "finding_risks:completed",
      "building_visual_decision_room:started", "building_visual_decision_room:completed",
    ]);
    const result = events.at(-1);
    expect(result?.type).toBe("result");
    const converted = result?.result as { html: string; semanticArtifact: unknown; visualPlan: unknown; result: { generatedTitle: string; roomKind: string; counts?: unknown } };
    expect(converted.result).toMatchObject({ generatedTitle: "Phase 10 streamed decision", roomKind: "decision_room" });
    expect(converted.result.counts).toEqual({ decisions: 1, risks: 0, tradeoffs: 0, actions: 0 });
    const stillUnpersisted = await context.request.get(`/api/collab/documents?workspaceId=${WORKSPACE}`);
    expect((await stillUnpersisted.json() as { documents: unknown[] }).documents).toHaveLength(beforeDocuments.documents.length);

    const created = await context.request.post("/api/collab/documents", {
      data: { name: "Untrusted browser title", html: converted.html, workspaceId: WORKSPACE, semanticArtifact: converted.semanticArtifact, visualPlan: converted.visualPlan },
    });
    expect(created.status()).toBe(201);
  });

  test("the conversion modal traps focus, restores it on Escape, and requires an explicit result confirmation", async ({ page, context }) => {
    await signIn(page, "phase10owner");
    const convert = page.locator("header").getByTitle("Convert Document");
    await convert.focus();
    await convert.click();
    const dialog = page.getByRole("dialog", { name: "Convert New Document" });
    await expect(dialog).toBeFocused();
    await dialog.getByLabel("Close conversion").focus();
    await page.keyboard.press("Shift+Tab");
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(convert).toBeFocused();

    await convert.click();
    await page.setViewportSize({ width: 375, height: 844 });
    const narrowDialog = page.getByRole("dialog", { name: "Convert New Document" });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await narrowDialog.getByRole("button", { name: "Paste HTML / Google Docs" }).click();
    await narrowDialog.getByTestId("convert-paste-textarea").fill("<h1>Phase 10 modal decision</h1><p>Approve the reviewed rollout.</p>");
    await narrowDialog.getByTestId("convert-submit-btn").click();
    const resultDialog = page.getByRole("dialog", { name: "Conversion result" });
    await expect(resultDialog.getByRole("heading", { name: "Phase 10 modal decision" })).toBeVisible();
    await expect(resultDialog.getByText("Decision room", { exact: true })).toBeVisible();
    await expect(resultDialog.getByLabel("Conversion findings")).toContainText("1 decision");
    await expect(resultDialog).toContainText("Nothing has been saved yet. Closing this dialog discards this result.");

    const before = await context.request.get(`/api/collab/documents?workspaceId=${WORKSPACE}`);
    const beforeDocuments = await before.json() as { documents: unknown[] };
    await resultDialog.getByTestId("conversion-confirm-create").click();
    await expect(resultDialog).toBeHidden();
    const after = await context.request.get(`/api/collab/documents?workspaceId=${WORKSPACE}`);
    expect((await after.json() as { documents: unknown[] }).documents).toHaveLength(beforeDocuments.documents.length + 1);
  });

  test("semantic degradation is labelled as a legacy result without fabricated findings", async ({ page }) => {
    await signIn(page, "phase10owner");
    await page.route("**/api/collab/convert**", async (route) => {
      const warning = "Semantic extraction was unavailable; this result stays on the legacy review surface.";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          fileName: "degraded-strategy-memo",
          html: "<article><h1>Legacy fallback</h1><p>Review this document directly.</p></article>",
          warnings: [warning],
          result: {
            schemaVersion: 1,
            generatedTitle: "Legacy fallback",
            roomKind: "legacy",
            warnings: [warning],
          },
        }),
      });
    });

    await page.locator("header").getByTitle("Convert Document").click();
    const dialog = page.getByRole("dialog", { name: "Convert New Document" });
    await dialog.getByRole("button", { name: "Paste HTML / Google Docs" }).click();
    await dialog.getByTestId("convert-paste-textarea").fill("<h1>Fallback source</h1><p>Decision text.</p>");
    await dialog.getByTestId("convert-submit-btn").click();

    const result = page.getByRole("dialog", { name: "Conversion result" });
    await expect(result.getByRole("heading", { name: "Legacy fallback" })).toBeVisible();
    await expect(result.getByText("Legacy review document", { exact: true })).toBeVisible();
    await expect(result.getByLabel("Conversion findings")).toHaveCount(0);
    await expect(result).toContainText("Semantic extraction was unavailable");
    await expect(result.getByTestId("conversion-confirm-create")).toHaveText("Create legacy review document");
  });

  test("outcome controls follow role and active-version state; legacy rooms remain outcome-free", async ({ page, context }) => {
    await signIn(page, "phase10viewer");
    await openRoom(page, "Phase 10 outcome room");
    const panel = page.getByTestId("decision-outcome-panel");
    await expect(panel).toBeVisible();
    // The outcome detail is collapsed by default; expand it to assert controls.
    await panel.getByTestId("decision-outcome-toggle").click();
    await expect(panel.getByRole("button", { name: "Mark Decided" })).toHaveCount(0);
    await expect(panel.locator("select")).toHaveCount(0);
    await openRoom(page, "Phase 10 legacy room");
    await expect(page.getByTestId("decision-outcome-panel")).toHaveCount(0);
    await page.setViewportSize({ width: 375, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.getByTestId("invitation-inbox-button").focus();
    await expect(page.getByTestId("invitation-inbox-button")).toBeFocused();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

    await signOut(page);
    await signIn(page, "phase10collaborator");
    await openRoom(page, "Phase 10 outcome room");
    const collaboratorPanel = page.getByTestId("decision-outcome-panel");
    await collaboratorPanel.getByTestId("decision-outcome-toggle").click();
    await expect(collaboratorPanel.getByRole("button", { name: "Mark Decided" })).toHaveCount(0);
    await collaboratorPanel.getByLabel("Disposition for Delivery risk").selectOption("mitigated");
    await expect.poll(async () => {
      const outcome = await context.request.get(`/api/collab/outcomes?documentId=${OUTCOME_ROOM}`);
      return ((await outcome.json()) as { riskDispositions: Array<{ disposition: string }> }).riskDispositions[0]?.disposition;
    }).toBe("mitigated");
  });

  test("owner cannot decide an active Draft, then refreshes a 409 and decides/relitigates the active Live version", async ({ page, context }) => {
    await signIn(page, "phase10owner");
    await openRoom(page, "Phase 10 outcome room");
    const panel = page.getByTestId("decision-outcome-panel");
    await panel.getByTestId("decision-outcome-toggle").click();
    const decide = panel.getByRole("button", { name: "Mark Decided" });
    await expect(decide).toBeDisabled();
    await expect(decide).toHaveAttribute("title", /active version is Draft/);

    const draftState = await roomState(context, OUTCOME_ROOM);
    const denied = await context.request.post("/api/collab/commands", {
      data: { documentId: OUTCOME_ROOM, expectedRevision: draftState.revision, command: "markDecisionDecided" },
    });
    expect(denied.status()).toBe(409);
    const published = await context.request.post("/api/collab/commands", {
      data: { documentId: OUTCOME_ROOM, expectedRevision: draftState.revision, command: "publishVersion", versionNumber: 2 },
    });
    expect(published.ok()).toBeTruthy();
    await page.reload();
    // Reload resets the panel to its collapsed default; re-expand to act on it.
    await panel.getByTestId("decision-outcome-toggle").click();
    await expect(decide).toBeEnabled();

    const staleState = await roomState(context, OUTCOME_ROOM);
    const concurrent = await context.request.post("/api/collab/commands", {
      data: { documentId: OUTCOME_ROOM, expectedRevision: staleState.revision, command: "setRiskDisposition", semanticNodeId: "risk_1", disposition: "open" },
    });
    expect(concurrent.ok()).toBeTruthy();
    await decide.click();
    await expect(page.getByText("This room changed. It was refreshed; please retry your action.")).toBeVisible();
    await expect(decide).toBeEnabled();
    await decide.click();
    await expect(panel).toContainText("Decided");
    await panel.getByLabel("Reason for reopening").selectOption("new_evidence");
    await panel.getByRole("button", { name: "Mark Relitigated" }).click();
    await expect(panel).toContainText("Open");
  });

  test("removing an active direct member revokes access on the next authoritative refresh", async ({ page, browser }) => {
    const collaboratorContext = await browser.newContext();
    try {
      const collaboratorPage = await collaboratorContext.newPage();
      await signIn(collaboratorPage, "phase10collaborator");
      await openRoom(collaboratorPage, "Phase 10 outcome room");
      await expect(collaboratorPage.getByTestId("decision-outcome-panel")).toBeVisible();

      await signIn(page, "phase10owner");
      await openRoom(page, "Phase 10 outcome room");
      const state = await roomState(page.context(), OUTCOME_ROOM);
      const removed = await page.context().request.post("/api/collab/commands", {
        data: {
          documentId: OUTCOME_ROOM,
          expectedRevision: state.revision,
          command: "removeRoomMember",
          targetAccountId: COLLABORATOR_ACCOUNT,
        },
      });
      expect(removed.ok()).toBeTruthy();

      await expect.poll(async () => (await collaboratorContext.request.get(`/api/collab?documentId=${OUTCOME_ROOM}`)).status()).toBe(403);
      await expect(collaboratorPage.getByText("You no longer have access to this room.")).toBeVisible({ timeout: 8_000 });
    } finally {
      await collaboratorContext.close();
    }
  });
});
