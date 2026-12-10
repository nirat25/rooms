import { expect, test } from "@playwright/test";

// The e2e server runs without ROOMS_PUBLIC_SITE, like a normal self-hosted instance.
test.describe("public-site parts are off by default", () => {
  test("/r/demo is a 404 and has no Markdown", async ({ page, request }) => {
    const res = await page.goto("/r/demo");
    expect(res?.status()).toBe(404);
    const md = await request.get("/r/demo?format=md");
    expect(md.status()).toBe(404);
  });

  test("the waitlist API is a 404", async ({ request }) => {
    const res = await request.post("/api/waitlist", { data: { email: "someone@example.com" } });
    expect(res.status()).toBe(404);
  });
});
