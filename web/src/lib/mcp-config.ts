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

export function isVendor(v: string): v is Vendor {
  return (VENDORS as readonly string[]).includes(v);
}

export function mcpUrl(base: string | undefined): string {
  return `${(base || "http://localhost:3000").replace(/\/+$/, "")}/api/mcp`;
}

/** Paste-ready setup text for one vendor. Contains the real token: show it once. */
export function buildMcpConfig(vendor: Vendor, url: string, token: string): { where: string; text: string } {
  const header = `Bearer ${token}`;
  const json = (obj: unknown) => JSON.stringify(obj, null, 2);
  switch (vendor) {
    case "claude-code":
      return { where: "Run in a terminal", text: `claude mcp add --transport http rooms ${url} --header "Authorization: ${header}"` };
    case "cursor":
      return { where: "Add to ~/.cursor/mcp.json", text: json({ mcpServers: { rooms: { url, headers: { Authorization: header } } } }) };
    case "codex":
      return {
        where: "Add to ~/.codex/config.toml",
        text: `[mcp_servers.rooms]\nurl = "${url}"\nhttp_headers = { Authorization = "${header}" }`,
      };
    case "gemini":
      return { where: "Add to ~/.gemini/settings.json", text: json({ mcpServers: { rooms: { httpUrl: url, headers: { Authorization: header } } } }) };
    case "claude":
      return {
        where: "Add to claude_desktop_config.json (needs Node for npx)",
        text: json({ mcpServers: { rooms: { command: "npx", args: ["-y", "mcp-remote", url, "--header", `Authorization:${header}`] } } }),
      };
    case "chatgpt":
      return {
        where: "In ChatGPT, add a custom MCP connector with this server URL and request header",
        text: `Server URL: ${url}\nHeader name: Authorization\nHeader value: ${header}`,
      };
    default:
      return { where: "Use in any MCP client that supports HTTP servers and custom headers", text: json({ mcpServers: { rooms: { url, headers: { Authorization: header } } } }) };
  }
}
