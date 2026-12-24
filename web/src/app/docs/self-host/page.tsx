import type { Metadata } from "next";
import { SELF_HOST_COMMANDS } from "@/lib/site";
import { Code, DocsPage, Lines, Note, Section, Steps } from "../parts";

export const metadata: Metadata = { title: "Self-host · Rooms" };

const ENV: { name: string; required: string; does: string }[] = [
  { name: "DATABASE_URL", required: "Set by compose", does: "Postgres address. Leave it alone." },
  { name: "NEXTAUTH_URL", required: "Behind a domain", does: "The public address of your site." },
  { name: "NEXTAUTH_SECRET", required: "No", does: "Signs logins. Made on first start." },
  { name: "ROOMS_ALLOWED_EMAILS", required: "No", does: "Comma list. Only these can sign up without an invite link." },
  { name: "ROOMS_ADMIN_EMAILS", required: "No", does: "Comma list. These accounts can make sign-up invite-only and make password reset links." },
  { name: "ROOMS_RATE_LIMITS", required: "No", does: "Limits on sign-in, sign-up, password reset and MCP. Set off to turn them off." },
  { name: "CRON_SECRET", required: "For the daily note", does: "Your scheduler sends it to /api/cron/daily." },
  { name: "LLM_PROVIDER", required: "No", does: "anthropic or openai." },
  { name: "ANTHROPIC_API_KEY", required: "No", does: "Model key for anthropic." },
  { name: "OPENAI_API_KEY", required: "No", does: "Model key for openai." },
  { name: "OPENAI_BASE_URL", required: "No", does: "Other OpenAI-compatible service." },
];

export default function SelfHostPage() {
  return (
    <DocsPage title="Self-host Rooms" here="self-host">
      <Section title="Requirements">
        <ul className="docs-list">
          <li>Git</li>
          <li>Docker with Compose</li>
          <li>Port 3000 free</li>
        </ul>
      </Section>
      <Section title="Start">
        <Code>{SELF_HOST_COMMANDS.join("\n")}</Code>
        <p>
          <Lines>{["Then open http://localhost:3000.", "Sign up, make a team, make a room."]}</Lines>
        </p>
        <Note>{["The first build takes a few minutes.", "Your data lives in Docker volumes."]}</Note>
      </Section>
      <Section title="Settings">
        <p>
          <Lines>{["Set them in a file named .env.", "Put it next to docker-compose.yml."]}</Lines>
        </p>
        <div className="docs-table">
          <table>
            <caption className="sr-only">Settings</caption>
            <thead>
              <tr>
                <th scope="col">
                  Name
                </th>
                <th scope="col">
                  Required?
                </th>
                <th scope="col">
                  What it does
                </th>
              </tr>
            </thead>
            <tbody>
              {ENV.map((e) => (
                <tr key={e.name}>
                  <th scope="row">
                    {e.name}
                  </th>
                  <td data-required={e.required}>{e.required}</td>
                  <td>{e.does}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <Section title="AI model keys">
        <p>
          <Lines>{["Rooms works without a model key.", "Your own AIs do the thinking.", "They connect over MCP."]}</Lines>
        </p>
        <Note>{["Ask in the app is not switched on yet.", "Until then, AIs are not offered room_ask."]}</Note>
      </Section>
      <Section title="Put it behind a domain">
        <Steps
          steps={[
            { lines: ["Point a proxy at port 3000.", "Use HTTPS."] },
            { lines: ["Set NEXTAUTH_URL in .env."], code: "NEXTAUTH_URL=https://rooms.example.com" },
            { lines: ["Restart the app."], code: "docker compose up -d" },
          ]}
        />
        <Note>{["Pass the Host and X-Forwarded-Proto headers.", "AIs connect to your domain plus /api/mcp."]}</Note>
      </Section>
      <Section title="Update">
        <Code>git pull && docker compose up --build</Code>
      </Section>
      <Section title="Back up">
        <Code>docker compose exec -T db pg_dump -U rooms rooms &gt; rooms-backup.sql</Code>
        <Note>{["Keep the file somewhere safe.", "The rooms-data volume holds the login secret."]}</Note>
      </Section>
    </DocsPage>
  );
}
