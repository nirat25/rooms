import { VENDORS, type Vendor } from "@rooms/core";

export const VENDOR_LABELS: Record<Vendor, string> = {
  claude: "Claude",
  chatgpt: "ChatGPT",
  cursor: "Cursor",
  "claude-code": "Claude Code",
  codex: "Codex",
  gemini: "Gemini",
  other: "Other",
};

export interface ConnectStep {
  text: string;
  /** A command or text to copy, shown under the step. */
  code?: string;
}

export interface ConnectApp {
  vendor: Vendor;
  name: string;
  sub: string;
  /** Plain-language limit of this app. Honest where sources disagree. */
  limit: string;
  steps: (address: string) => ConnectStep[];
}

const SIGN_IN = "Sign in to Rooms in your browser and click Allow.";

/**
 * The apps on the Connect page, all equal, alphabetical. The main path is: paste one address, sign in, click Allow.
 * Menu names and commands checked against each app's own help pages on 2026-12-09:
 * - Claude: https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp
 *   Customize > Connectors > + Add > Add custom connector > Continue > sign-in method > Add. All plans (Free: one).
 *   Team and Enterprise: an owner adds it in Organization settings > Connectors (Custom > Web); members then click Connect.
 *   Older apps called the first menu Settings > Connectors, so the page names both.
 * - ChatGPT: https://developers.openai.com/api/docs/guides/developer-mode
 *   chatgpt.com/plugins > plus > add custom server > Connection URL > OAuth > Create as a plugin > install it; use with @.
 *   Older guides describe Settings > Connectors > Advanced > Developer mode. The page lists no plan requirement, so the
 *   limit says "depends on your plan and workspace".
 * - Cursor: https://cursor.com/docs/mcp (the docs host redirected to an unrelated site on 2026-12-09; confirmed from search
 *   summaries only). ~/.cursor/mcp.json with `mcpServers.<name>.url`; Cursor opens the browser to sign in on first use.
 *   Settings menu names differ between sources (Tools & MCP, Customize), so the page uses the file.
 * - Codex: https://learn.chatgpt.com/docs/extend/mcp?surface=cli (was developers.openai.com/codex/mcp).
 *   `codex mcp add <name> --url <url>`, then `codex mcp login <name>` (`--no-browser` without a local browser).
 *   The bare `add --url` form is inferred from an example with extra flags.
 * - Gemini CLI: https://geminicli.com/docs/tools/mcp-server/ `gemini mcp add --transport http <name> <url>`, then `/mcp auth <name>`.
 *   Needs a local browser.
 * - Claude Code: https://code.claude.com/docs/en/mcp `claude mcp add --transport http <name> <url>`, then `/mcp`, pick the
 *   server and sign in (or `claude mcp login <name>`).
 * Sign-in ("Allow") depends on the Rooms sign-in work (task R3-T8) being live.
 */
export const CONNECT_APPS: ConnectApp[] = [
  {
    vendor: "chatgpt",
    name: "ChatGPT",
    sub: "Web and app",
    limit:
      "Whether you can add a custom connector depends on your plan and your workspace settings. In a company workspace, an admin may need to allow it. ChatGPT menu names change often.",
    steps: () => [
      { text: "In ChatGPT, open Plugins, choose the plus button, then the option to add a custom server." },
      { text: "Paste the address and choose the sign-in option. Then create it and install it." },
      { text: `${SIGN_IN} To use it, type @ and its name in a chat.` },
    ],
  },
  {
    vendor: "claude",
    name: "Claude",
    sub: "Web and desktop app",
    limit:
      "Custom connectors work on every Claude plan (Free allows one). On Team and Enterprise plans, an owner adds it once in Organization settings, then each person clicks Connect.",
    steps: () => [
      { text: "In Claude, open Customize, then Connectors (in older versions: Settings, then Connectors)." },
      { text: "Choose Add, then Add custom connector, paste the address and choose Continue." },
      { text: `Choose the sign-in option. ${SIGN_IN}` },
    ],
  },
  {
    vendor: "claude-code",
    name: "Claude Code",
    sub: "Terminal",
    limit: "Needs a web browser on the same machine to sign in.",
    steps: (a) => [
      { text: "In a terminal, run this command.", code: `claude mcp add --transport http rooms ${a}` },
      { text: "Start Claude Code, type /mcp and choose rooms." },
      { text: SIGN_IN },
    ],
  },
  {
    vendor: "codex",
    name: "Codex",
    sub: "Terminal",
    limit: "Needs a web browser on the same machine to sign in. On a machine without one, add --no-browser to the second command.",
    steps: (a) => [
      { text: "In a terminal, run this command.", code: `codex mcp add rooms --url ${a}` },
      { text: "Then run this command.", code: "codex mcp login rooms" },
      { text: SIGN_IN },
    ],
  },
  {
    vendor: "cursor",
    name: "Cursor",
    sub: "Editor",
    limit: "Cursor menu names differ between versions, so these steps use its settings file. Merge the entry with any servers you already have.",
    steps: (a) => [
      { text: "Open the file ~/.cursor/mcp.json." },
      { text: "Add this entry.", code: JSON.stringify({ mcpServers: { rooms: { url: a } } }, null, 2) },
      { text: `Restart Cursor. ${SIGN_IN}` },
    ],
  },
  {
    vendor: "gemini",
    name: "Gemini CLI",
    sub: "Terminal",
    limit: "Needs a web browser on the same machine to sign in.",
    steps: (a) => [
      { text: "In a terminal, run this command.", code: `gemini mcp add --transport http rooms ${a}` },
      { text: "Start Gemini CLI and type /mcp auth rooms." },
      { text: SIGN_IN },
    ],
  },
  {
    vendor: "other",
    name: "Other",
    sub: "Any other app",
    limit: "Not every app can add a connector. If yours cannot, use the options below.",
    steps: () => [
      { text: "In your AI app, find where you add a custom connector or a remote server." },
      { text: "Paste the address. Choose the sign-in option if the app asks." },
      { text: SIGN_IN },
    ],
  },
];

type AgentLike = { id: string; source?: "token" | "oauth"; clientName?: string; createdAt?: string; lastUsedAt?: string };

/**
 * Agent fields the sign-in work adds (source, clientName, createdAt, lastUsedAt, all optional).
 * Read them through this so older records still work: no source means a token; no createdAt falls back to the id's time.
 */
export function agentMeta(a: AgentLike): { source: "token" | "oauth"; clientName?: string; createdAt: string | null; lastUsedAt?: string } {
  return {
    source: a.source ?? "token",
    ...(a.clientName ? { clientName: a.clientName } : {}),
    createdAt: a.createdAt ?? createdAtFromId(a.id),
    ...(a.lastUsedAt ? { lastUsedAt: a.lastUsedAt } : {}),
  };
}

/** "9 Dec". */
export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** How an app is named in lists: "ChatGPT" or "Claude Code on Maya's MacBook". */
export function agentName(a: AgentLike & { vendor: Vendor; machine: string; label: string }): string {
  if (agentMeta(a).source === "oauth") return a.clientName ?? VENDOR_LABELS[a.vendor];
  return a.label && a.label !== `${a.vendor} on ${a.machine}` ? a.label : `${VENDOR_LABELS[a.vendor]} on ${a.machine}`;
}

/** The full time an agent was created, from its sortable id ("agt_" + 9 base-36 time chars). Null if not in that shape. */
export function createdAtFromId(id: string): string | null {
  const m = /^agt_([0-9a-z]{9})/.exec(id);
  if (!m) return null;
  const ms = parseInt(m[1], 36);
  return Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : null;
}

export function isVendor(v: string): v is Vendor {
  return (VENDORS as readonly string[]).includes(v);
}

export function mcpUrl(base: string | undefined): string {
  return `${(base || "http://localhost:3000").replace(/\/+$/, "")}/api/mcp`;
}

/** When an agent was created, read from its sortable id ("agt_" + 9 base-36 time chars). Null if the id is not in that shape. */
export function createdFromId(id: string): string | null {
  const m = /^agt_([0-9a-z]{9})/.exec(id);
  if (!m) return null;
  const ms = parseInt(m[1], 36);
  return Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString().slice(0, 10) : null;
}

export interface McpConfig {
  where: string;
  text: string;
  /** A plain-language limit of this AI, shown above the config when set. */
  limit?: string;
}

/**
 * Paste-ready setup text for one vendor. Contains the real token: show it once.
 *
 * Vendor formats, checked against each vendor's docs on 2026-12-09:
 * - claude-code: https://code.claude.com/docs/en/mcp (`claude mcp add --transport http <name> <url> --header "Authorization: Bearer ..."`).
 * - codex: https://learn.chatgpt.com/docs/extend/mcp (was developers.openai.com/codex/mcp). `[mcp_servers.<name>]` with `url` and `http_headers`; `bearer_token_env_var` is the env-var option.
 * - cursor: https://cursor.com/docs/mcp. The docs fetch redirected to an unrelated host, so the format (`mcpServers.<name>.{url, headers}` in ~/.cursor/mcp.json) was confirmed from a search summary only.
 * - gemini: https://geminicli.com/docs/tools/mcp-server/ (`httpUrl` is the streamable HTTP key; `url` means SSE; `headers` beside it; ~/.gemini/settings.json).
 * - claude (desktop): https://modelcontextprotocol.io/docs/develop/connect-local-servers (file path, restart) and https://github.com/geelen/mcp-remote (bridge; the token goes in `env` so the space after "Bearer" survives on Windows). No official Anthropic doc for a custom-connector header was found, so the page uses the bridge.
 * - chatgpt: https://developers.openai.com/api/docs/guides/developer-mode. Custom MCP servers accept OAuth or no sign-in only; no bearer token or custom header is documented. The page says so and gives Codex as the closest working path.
 */
export function buildMcpConfig(vendor: Vendor, url: string, token: string): McpConfig {
  const header = `Bearer ${token}`;
  const json = (obj: unknown) => JSON.stringify(obj, null, 2);
  const codexToml = `[mcp_servers.rooms]\nurl = "${url}"\nhttp_headers = { Authorization = "${header}" }`;
  switch (vendor) {
    case "claude-code":
      return {
        where: "Run this in a terminal. Then type /mcp in Claude Code to check it.",
        text: `claude mcp add --transport http rooms ${url} --header "Authorization: ${header}"`,
      };
    case "cursor":
      return {
        where: "Add this to ~/.cursor/mcp.json (merge it with any servers you already have), then restart Cursor.",
        text: json({ mcpServers: { rooms: { url, headers: { Authorization: header } } } }),
      };
    case "codex":
      return { where: "Add this to ~/.codex/config.toml, then start a new Codex session.", text: codexToml };
    case "gemini":
      return {
        where: "Add this to ~/.gemini/settings.json (merge it with any servers you already have).",
        text: json({ mcpServers: { rooms: { httpUrl: url, headers: { Authorization: header } } } }),
      };
    case "claude":
      return {
        where: "Add this to claude_desktop_config.json (Settings, Developer, Edit Config), then quit and reopen Claude. It needs Node.js.",
        limit: "Claude on the web cannot send a token to a server. Use the Claude desktop app.",
        text: json({
          mcpServers: {
            rooms: {
              command: "npx",
              args: ["-y", "mcp-remote@0.16.6", url, "--header", "Authorization:${ROOMS_AUTH}"],
              env: { ROOMS_AUTH: header },
            },
          },
        }),
      };
    case "chatgpt":
      return {
        where: "Use Codex, OpenAI's coding agent. Add this to ~/.codex/config.toml, then start a new Codex session.",
        limit:
          "ChatGPT cannot connect to Rooms yet. Its custom MCP connectors sign in with OAuth or with nothing, and they cannot send a token. The closest working path is Codex, which works with the same OpenAI account.",
        text: codexToml,
      };
    default:
      return {
        where: "Use in any MCP client that supports HTTP servers and custom headers",
        text: json({ mcpServers: { rooms: { url, headers: { Authorization: header } } } }),
      };
  }
}
