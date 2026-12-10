import type { Metadata } from "next";
import { Page, Section } from "@/components/ui";
import { Code, DocsNav, Lines, Steps, mcpAddress, requestOrigin, type Step } from "./parts";

export const metadata: Metadata = { title: "Connect your AI · Rooms" };
export const dynamic = "force-dynamic";

const SIGN_IN = ["Sign in to Rooms in your browser.", "Click Allow."];

interface App {
  id: string;
  name: string;
  notes: string[];
  showAddress: boolean;
  steps: (address: string) => Step[];
}

// Menu names and commands match the Connect page in the app (web/src/lib/mcp-config.ts).
const APPS: App[] = [
  {
    id: "claude",
    name: "Claude (claude.ai and Claude Desktop)",
    notes: ["Every Claude plan can add a custom connector.", "Team and Enterprise: an owner adds it once."],
    showAddress: true,
    steps: () => [
      { lines: ["Open Customize, then Connectors.", "Older versions: Settings, then Connectors."] },
      { lines: ["Choose Add, then Add custom connector."] },
      { lines: ["Paste the address.", "Choose Continue."] },
      { lines: ["Choose the sign-in option.", ...SIGN_IN] },
    ],
  },
  {
    id: "claude-code",
    name: "Claude Code",
    notes: ["You need a browser on the same machine."],
    showAddress: false,
    steps: (a) => [
      { lines: ["Run this command in a terminal."], code: `claude mcp add --transport http rooms ${a}` },
      { lines: ["Start Claude Code.", "Type /mcp and choose rooms."] },
      { lines: SIGN_IN },
    ],
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    notes: ["Your plan or workspace may block custom connectors.", "Menu names change often."],
    showAddress: true,
    steps: () => [
      { lines: ["Open Plugins.", "Choose the plus button."] },
      { lines: ["Choose the option to add a custom server."] },
      { lines: ["Paste the address.", "Choose the sign-in option."] },
      { lines: ["Create it, then install it."] },
      { lines: SIGN_IN },
      { lines: ["In a chat, type @ and its name."] },
    ],
  },
  {
    id: "cursor",
    name: "Cursor",
    notes: ["Keep servers you already have."],
    showAddress: false,
    steps: (a) => [
      { lines: ["Open the file ~/.cursor/mcp.json."] },
      { lines: ["Add this entry."], code: JSON.stringify({ mcpServers: { rooms: { url: a } } }, null, 2) },
      { lines: ["Restart Cursor.", ...SIGN_IN] },
    ],
  },
  {
    id: "codex",
    name: "Codex",
    notes: ["You need a browser on the same machine.", "No browser?", "Add --no-browser to the login command."],
    showAddress: false,
    steps: (a) => [
      { lines: ["Run this command."], code: `codex mcp add rooms --url ${a}` },
      { lines: ["Then run this command."], code: "codex mcp login rooms" },
      { lines: SIGN_IN },
    ],
  },
  {
    id: "gemini",
    name: "Gemini CLI",
    notes: ["You need a browser on the same machine."],
    showAddress: false,
    steps: (a) => [
      { lines: ["Run this command."], code: `gemini mcp add --transport http rooms ${a}` },
      { lines: ["Start Gemini CLI.", "Type /mcp auth rooms."] },
      { lines: SIGN_IN },
    ],
  },
];

export default async function DocsPage() {
  const address = mcpAddress(await requestOrigin());
  return (
    <Page title="Connect your AI">
      <DocsNav here="connect" />
      <div className="space-y-1">
        <Lines>{["Every app uses the same address.", "Use two AIs? Connect both."]}</Lines>
      </div>
      <Section title="Your address">
        <Code label="MCP address">{address}</Code>
      </Section>
      {APPS.map((app) => (
        <section key={app.id} id={app.id} className="space-y-3">
          <h2 className="text-lg font-semibold">{app.name}</h2>
          <p className="text-sm text-muted">
            <Lines>{app.notes}</Lines>
          </p>
          {app.showAddress ? <Code label={`${app.name} address`}>{address}</Code> : null}
          <Steps steps={app.steps(address)} />
        </section>
      ))}
      <Section title="Another app">
        <p>
          <Lines>{["Find where it adds a custom connector.", "Paste the address.", "Choose sign-in if it asks."]}</Lines>
        </p>
      </Section>
    </Page>
  );
}
