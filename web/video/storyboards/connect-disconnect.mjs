import { TEAM, VIDEO_BASE, clickOn, colorScheme, connectQuietly, narrator, pointAt, prepareAt, scale, viewport } from "./lib.mjs";

export { colorScheme, scale, viewport };
export const url = `${VIDEO_BASE}/signin`;

export async function prepare(page) {
  await prepareAt(page, `/t/${TEAM}`);
  await connectQuietly(page, "ChatGPT", "https://chatgpt.com/connector_platform_oauth_redirect");
  await connectQuietly(page, "Claude", "https://claude.ai/api/mcp/auth_callback");
  await connectQuietly(page, "Cursor", "http://127.0.0.1:8977/callback");
  await page.goto(`${VIDEO_BASE}/t/${TEAM}/tokens`, { waitUntil: "networkidle" });
}

export async function run(s) {
  const { page } = s;
  const say = narrator(s);
  await say("See which AIs can use your rooms", 2200);
  await pointAt(s, page.getByRole("heading", { name: "Connected apps" }), { at: [0.1, 0.5] });
  await pointAt(s, page.getByRole("listitem").filter({ hasText: "Claude" }).first(), { at: [0.3, 0.5] });
  await say("Each one shows when it connected and if it is used", 2400);
  await say("To stop one, choose Disconnect", 600);
  await clickOn(s, page.getByRole("button", { name: "Disconnect Cursor" }));
  await page.getByText(/disconnected/).first().waitFor();
  await s.wait(1500);
  await pointAt(s, page.getByRole("listitem").filter({ hasText: "Cursor" }).first(), { at: [0.3, 0.5] });
  await say("Cursor is disconnected. It can no longer read or post", 3000);
}
