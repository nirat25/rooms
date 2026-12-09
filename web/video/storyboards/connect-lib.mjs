// One storyboard per AI app: the real Connect page, our own step card for the app we cannot film, the real consent
// page, then the Connect page saying Connected. Steps come from the app's own source (STEPS_JSON, made by dump-steps.ts).
import { readFileSync } from "node:fs";
import { MCP, TEAM, VIDEO_BASE, clickOn, colorScheme, doneCardHtml, exchange, narrator, pkce, pointAt, prepareAt, registerClient, scale, scrollBy, stepCardHtml, viewport } from "./lib.mjs";

const APPS = {
  chatgpt: { client: "ChatGPT", redirect: "https://chatgpt.com/connector_platform_oauth_redirect", where: "In ChatGPT: Plugins, then the plus button", label: "In ChatGPT" },
  claude: { client: "Claude", redirect: "https://claude.ai/api/mcp/auth_callback", where: "In Claude: Customize, then Connectors", label: "In Claude" },
  "claude-code": { client: "Claude Code", redirect: "http://127.0.0.1:8976/callback", where: "In your terminal: run the command", label: "In your terminal" },
  codex: { client: "Codex", redirect: "http://127.0.0.1:1455/callback", where: "In your terminal: run the two commands", label: "In your terminal" },
  cursor: { client: "Cursor", redirect: "http://127.0.0.1:8977/callback", where: "In Cursor: add the entry to its settings file", label: "In Cursor" },
  gemini: { client: "Gemini CLI", redirect: "http://127.0.0.1:8978/callback", where: "In your terminal: run the command", label: "In your terminal" },
  other: { client: "My AI app", redirect: "http://127.0.0.1:8979/callback", where: "In your AI app: add a custom connector", label: "In your AI app" },
};

export function makeConnect(vendor) {
  const app = APPS[vendor];
  const steps = JSON.parse(readFileSync(process.env.STEPS_JSON, "utf8"))[vendor];
  const re = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return {
    url: `${VIDEO_BASE}/signin`,
    viewport,
    scale,
    colorScheme,
    prepare: (page) => prepareAt(page, `/t/${TEAM}/connect`),
    async run(s) {
      const { page } = s;
      const say = narrator(s);
      const radio = page.getByRole("radio", { name: new RegExp(`^${re(steps.name)}\\s*${re(steps.sub)}`) });

      await say(vendor === "other" ? "Connect any other AI app to Rooms" : `Connect ${steps.name} to Rooms`, 2000);
      await say("1. Copy the address", 600);
      await clickOn(s, page.getByRole("button", { name: "Copy address" }));
      await s.wait(1500);
      await say(`2. Pick ${steps.name}`, 600);
      await clickOn(s, radio);
      await s.wait(1300);
      await say(vendor === "other" ? "3. Add it to your app: three steps" : `3. Add it to ${steps.name}: three steps`, 600);
      const list = page.getByRole("list").filter({ hasText: "Sign in to Rooms" }).first();
      await scrollBy(s, 260);
      await pointAt(s, list, { at: [0.3, 0.2] });
      await s.wait(2300);

      // Our own card for the app we cannot film.
      await page.setContent(stepCardHtml({ app: steps.name, label: app.label, steps: steps.steps.slice(0, -1) }));
      await s.move(viewport.width * 0.62, viewport.height * 0.62, 700);
      await say(app.where, 4200);

      // The real consent page, reached the way the app would reach it.
      const clientId = await registerClient(app.client, app.redirect);
      const { verifier, challenge } = pkce();
      const origin = new URL(app.redirect).origin;
      let back = null;
      // Never reach the app's real site: take the redirect off the consent answer and show our own card instead.
      await page.route("**/oauth/consent", async (route) => {
        const req = route.request();
        const cookie = (await page.context().cookies(VIDEO_BASE)).map((c) => `${c.name}=${c.value}`).join("; ");
        const r = await fetch(req.url(), { method: "POST", redirect: "manual", headers: { cookie, origin: VIDEO_BASE, "content-type": "application/x-www-form-urlencoded" }, body: req.postData() ?? "" });
        const loc = r.headers.get("location");
        if (loc && loc.startsWith(origin)) {
          back = new URL(loc);
          await route.fulfill({ status: 200, contentType: "text/html", body: doneCardHtml(steps.name) });
        } else await route.fulfill({ status: r.status, contentType: "text/html", body: await r.text() });
      });
      const q = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: app.redirect, code_challenge: challenge, code_challenge_method: "S256", state: "video", resource: MCP, scope: "rooms" });
      await page.goto(`${VIDEO_BASE}/oauth/authorize?${q}`, { waitUntil: "networkidle" });
      await say("Rooms asks if the app may use your rooms", 2400);
      const allow = page.getByRole("button", { name: "Allow" });
      await pointAt(s, allow);
      await say("Click Allow", 1200);
      await s.click();
      while (!back) await s.wait(100);
      await s.wait(700);
      await say(vendor === "other" ? "Done. Go back to your app." : `Done. Go back to ${steps.name}.`, 2000);

      // Back on the Connect page, which watches for a new app. The app now finishes its sign-in.
      await page.goto(`${VIDEO_BASE}/t/${TEAM}/connect`, { waitUntil: "networkidle" });
      await radio.check();
      await scrollBy(s, 700);
      await exchange({ clientId, code: back.searchParams.get("code"), redirect: app.redirect, verifier });
      await page.getByTestId("connected").waitFor({ timeout: 15000 });
      await pointAt(s, page.getByTestId("connected"), { at: [0.2, 0.3] });
      await say(vendor === "other" ? "Connected. Your app can now read and post in your rooms." : `Connected. ${steps.name} can now read and post in your rooms.`, 3000);

      if (vendor === "other") {
        await say("No connector at all? Use a room link or a brief", 2000);
        await clickOn(s, page.getByText("If your app has no connectors"));
        await scrollBy(s, 420);
        await clickOn(s, page.getByRole("button", { name: "Create room link" }));
        await s.wait(1500);
        await say("A read-only room link, for any AI that opens web pages", 2300);
        await clickOn(s, page.getByRole("button", { name: "Copy room brief" }));
        await say("Or copy the room brief and paste it into any chat", 2600);
      }
    },
  };
}
