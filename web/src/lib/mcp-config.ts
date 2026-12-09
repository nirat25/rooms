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

/** The AIs offered on the Connect page, all equal. Order is alphabetical by label. */
export const CONNECT_CHOICES: { vendor: Vendor; name: string; sub: string }[] = [
  { vendor: "chatgpt", name: "ChatGPT", sub: "Web and app" },
  { vendor: "claude", name: "Claude", sub: "Desktop app" },
  { vendor: "claude-code", name: "Claude Code", sub: "Terminal" },
  { vendor: "codex", name: "Codex", sub: "Terminal" },
  { vendor: "cursor", name: "Cursor", sub: "Editor" },
  { vendor: "gemini", name: "Gemini CLI", sub: "Terminal" },
];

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
