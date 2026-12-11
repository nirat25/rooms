// Shared helpers for the help-video storyboards. Select by role and visible text, never by CSS class or pixel.
import { createHash, randomBytes } from "node:crypto";
import { DEMO } from "../demo.mjs";

/** The demo server. Set VIDEO_BASE to move it. */
export const VIDEO_BASE = process.env.VIDEO_BASE ?? "http://localhost:3300";
export const TEAM = "northwind";
export const viewport = { width: 1440, height: 810 };
export const scale = 1; // 1440x810 frames: the size Chrome paints at a steady 60 fps (twice the pixels paints at 30)
export const colorScheme = "light";
export const url = `${VIDEO_BASE}/signin`;
export const MCP = `${VIDEO_BASE}/api/mcp`;

export async function signIn(page) {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: VIDEO_BASE });
  await page.getByLabel("Email").fill(DEMO.email);
  await page.getByLabel("Password").fill(DEMO.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/t\//);
}

/** What the pictures show instead of the local demo server's address: the live site's address. */
export const LIVE_ORIGIN = "https://rooms.niratpatel.com";

/** Keeps the demo server's address out of the picture: every page shows the live address in its place. */
export async function liveAddress(page) {
  await page.addInitScript(
    ({ from, to }) => {
      const fix = () => {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = walker.nextNode())) if (n.nodeValue.includes(from)) n.nodeValue = n.nodeValue.split(from).join(to);
      };
      const start = () => {
        fix();
        new MutationObserver(fix).observe(document.body, { subtree: true, childList: true, characterData: true });
      };
      if (document.body) start();
      else document.addEventListener("DOMContentLoaded", start);
    },
    { from: VIDEO_BASE, to: LIVE_ORIGIN },
  );
}

export async function prepareAt(page, path) {
  await liveAddress(page);
  await signIn(page);
  await page.goto(`${VIDEO_BASE}${path}`, { waitUntil: "networkidle" });
}

/** Captions: each stays at least `holdMs` so it can be read. */
export function narrator(s) {
  return async (text, holdMs = 1900) => {
    s.caption(text);
    await s.wait(holdMs);
  };
}

/**
 * Scrolls the nearest scrolling parent of `locator` (or the page) by `dy` pixels, eased over `ms`, one step per
 * animation frame, so a scroll is a glide and never a jump.
 */
export async function glide(s, locator, dy, ms = 900) {
  const run = (node, a) => {
    let el = node === document.body ? document.elementFromPoint(innerWidth / 2, innerHeight / 2) : node;
    while (el && el !== document.documentElement) {
      const o = getComputedStyle(el).overflowY;
      if (/(auto|scroll)/.test(o) && el.scrollHeight > el.clientHeight + 1) break;
      el = el.parentElement;
    }
    if (!el || el === document.documentElement) el = document.scrollingElement;
    const prev = el.style.scrollBehavior;
    el.style.scrollBehavior = "auto";
    const from = el.scrollTop;
    const to = Math.max(0, Math.min(el.scrollHeight - el.clientHeight, from + a.dy));
    return new Promise((done) => {
      const t0 = performance.now();
      const step = (t) => {
        const k = Math.min(1, (t - t0) / a.ms);
        const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
        el.scrollTop = from + (to - from) * e;
        if (k < 1) requestAnimationFrame(step);
        else {
          el.style.scrollBehavior = prev;
          done(undefined);
        }
      };
      requestAnimationFrame(step);
    });
  };
  await locator.evaluate(run, { dy, ms });
  await s.wait(250);
}

/** Scrolls (eased) until the locator is centred in its scroller, only if it is not already comfortably in view. */
async function bringIntoView(s, el) {
  const off = await el.evaluate((n) => {
    const r = n.getBoundingClientRect();
    const margin = 90;
    if (r.top >= margin && r.bottom <= innerHeight - margin) return 0;
    return r.top + r.height / 2 - innerHeight / 2;
  });
  if (Math.abs(off) > 1) await glide(s, el, off, 800);
}

/** Glide to a locator (centre, or `at` = [0..1, 0..1] inside it), pause briefly. */
export async function pointAt(s, locator, { ms = 900, at = [0.5, 0.5] } = {}) {
  const el = locator.first();
  await el.waitFor({ state: "visible", timeout: 10000 });
  await bringIntoView(s, el);
  const box = await el.boundingBox({ timeout: 10000 });
  if (!box) throw new Error("Nothing visible to point at");
  await s.move(box.x + box.width * at[0], box.y + box.height * at[1], ms);
  await s.wait(250);
}

export async function clickOn(s, locator, opts) {
  await pointAt(s, locator, opts);
  await s.click();
  await s.wait(500);
}

export async function typeInto(s, locator, text) {
  await clickOn(s, locator);
  await s.type(text);
  await s.wait(400);
}

/** Scrolls the panel that is under the middle of the screen by `dy`, eased. */
export const scrollBy = async (s, dy, ms = 1000) => {
  await glide(s, s.page.locator("body"), dy, ms);
  await s.wait(300);
};

// ---- OAuth client, the way an AI app does it ----
export const pkce = () => {
  const verifier = randomBytes(48).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
};

export async function registerClient(name, redirect) {
  const res = await fetch(`${VIDEO_BASE}/oauth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ client_name: name, redirect_uris: [redirect], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }),
  });
  if (res.status !== 201) throw new Error(`register ${res.status}`);
  return (await res.json()).client_id;
}

export async function exchange({ clientId, code, redirect, verifier }) {
  const res = await fetch(`${VIDEO_BASE}/oauth/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", client_id: clientId, code, redirect_uri: redirect, code_verifier: verifier, resource: MCP }),
  });
  if (!res.ok) throw new Error(`token ${res.status} ${await res.text()}`);
  return res.json();
}

// ---- our own step cards (warm paper, plain text, no vendor look) ----
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const CARD_CSS = `html,body{margin:0;height:100%;background:#d9cfbf;font-family:-apple-system,"Helvetica Neue",Arial,sans-serif;color:#1b1915}
body{display:grid;place-items:center}.sheet{width:760px;background:#f8f5ef;border-radius:22px;border:1px solid rgba(40,32,20,.12);padding:40px 46px}
.k{font-size:15px;color:#58513f;margin:0 0 10px}h1{font-size:34px;margin:0 0 22px;letter-spacing:-.01em}
ol{margin:0;padding-left:26px;font-size:23px;line-height:1.5}li{margin-bottom:12px}
pre{margin:10px 0 0;background:#fff;border:1px solid rgba(40,32,20,.12);border-radius:12px;padding:16px 18px;font:500 19px/1.45 ui-monospace,Menlo,monospace;white-space:pre-wrap;word-break:break-all}
.big{font-size:30px;margin:0}`;

/** One card for the apps we cannot film: the four ways to add the address, grouped by kind. Plain text, no vendor look. */
export function kindsCardHtml() {
  const rows = [
    ["Connectors screen", "Claude, ChatGPT", "Paste the address, then sign in."],
    ["Terminal command", "Claude Code, Codex, Gemini CLI", "Run the command from step 3."],
    ["Settings file", "Cursor", "Add the entry to the file."],
    ["Any other MCP app", "", "Add it as a custom connector."],
  ];
  const items = rows
    .map(([kind, apps, how]) => `<li><b>${esc(kind)}</b>${apps ? `<span class="a">${esc(apps)}</span>` : ""}<span>${esc(how)}</span></li>`)
    .join("");
  return `<style>${CARD_CSS}ul{list-style:none;margin:0;padding:0}li{padding:14px 0;border-top:1px solid rgba(40,32,20,.12);display:grid;gap:3px;font-size:23px}li b{font-size:25px}.a{color:#58513f}</style><div class="sheet"><p class="k">In your AI app</p><h1>Four ways to add it</h1><ul>${items}</ul></div>`;
}

export function doneCardHtml() {
  return `<style>${CARD_CSS}</style><div class="sheet"><p class="k">Back in your app</p><h1>Allowed.</h1><p class="big">Go back to your AI app.</p></div>`;
}

/** Connects an app for the signed-in person without filming it (used to set up a take). */
export async function connectQuietly(page, client, redirect) {
  const clientId = await registerClient(client, redirect);
  const { verifier, challenge } = pkce();
  let code = null;
  await page.route("**/oauth/consent", async (route) => {
    const req = route.request();
    const cookie = (await page.context().cookies(VIDEO_BASE)).map((c) => `${c.name}=${c.value}`).join("; ");
    const r = await fetch(req.url(), { method: "POST", redirect: "manual", headers: { cookie, origin: VIDEO_BASE, "content-type": "application/x-www-form-urlencoded" }, body: req.postData() ?? "" });
    code = new URL(r.headers.get("location")).searchParams.get("code");
    await route.fulfill({ status: 200, contentType: "text/html", body: "ok" });
  });
  const q = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: redirect, code_challenge: challenge, code_challenge_method: "S256", state: "setup", resource: MCP, scope: "rooms" });
  await page.goto(`${VIDEO_BASE}/oauth/authorize?${q}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Allow" }).click();
  while (!code) await page.waitForTimeout(100);
  await page.unroute("**/oauth/consent");
  await exchange({ clientId, code, redirect, verifier });
}
