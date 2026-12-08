import { expect, test } from "@playwright/test";
import { createTeam, signUp, uid } from "./helpers";

// Runs against the second dev server, which sets ROOMS_ALLOWED_EMAILS
// (see playwright.config.ts).

test("sign-up is refused for an email outside ROOMS_ALLOWED_EMAILS", async ({ page }) => {
  await signUp(page, "Stranger", `stranger-${uid()}@example.com`);
  await expect(page.locator("main [role=alert]")).toContainText("Sign-up is not open to this email address.");
  await expect(page).toHaveURL(/\/signup$/);
});

test("sign-up works for an allowed email, ignoring case", async ({ page }) => {
  // Allowed emails are single-use per server run, so only this test uses them.
  await signUp(page, "Allowed", "ALLOWED-person@example.com");
  await createTeam(page, `Gated ${uid()}`);
});
