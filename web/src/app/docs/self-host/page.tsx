import type { Metadata } from "next";
import { SELF_HOST_COMMANDS } from "@/lib/site";
import { Page, Section } from "@/components/ui";
import { Code, DocsNav, Lines, Steps } from "../parts";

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
    <Page title="Self-host Rooms">
      <DocsNav here="self-host" />
      <Section title="Requirements">
        <ul className="list-disc space-y-1 pl-6">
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
        <p className="text-sm text-muted">
          <Lines>{["The first build takes a few minutes.", "Your data lives in Docker volumes."]}</Lines>
        </p>
      </Section>
      <Section title="Settings">
        <p>
          <Lines>{["Set them in a file named .env.", "Put it next to docker-compose.yml."]}</Lines>
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">Settings</caption>
            <thead>
              <tr className="border-b border-stone-300 dark:border-stone-700">
                <th scope="col" className="py-2 pr-4 font-medium">
                  Name
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Required?
                </th>
                <th scope="col" className="py-2 font-medium">
                  What it does
                </th>
              </tr>
            </thead>
            <tbody>
              {ENV.map((e) => (
                <tr key={e.name} className="border-b border-stone-200 align-top dark:border-stone-800">
                  <th scope="row" className="py-2 pr-4 font-mono text-xs font-normal">
                    {e.name}
                  </th>
                  <td className="py-2 pr-4">{e.required}</td>
                  <td className="py-2">{e.does}</td>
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
        <p className="text-sm text-muted">
          <Lines>{["Ask in the app is not switched on yet.", "Until then, AIs are not offered room_ask."]}</Lines>
        </p>
      </Section>
      <Section title="Put it behind a domain">
        <Steps
          steps={[
            { lines: ["Point a proxy at port 3000.", "Use HTTPS."] },
            { lines: ["Set NEXTAUTH_URL in .env."], code: "NEXTAUTH_URL=https://rooms.example.com" },
            { lines: ["Restart the app."], code: "docker compose up -d" },
          ]}
        />
        <p className="text-sm text-muted">
          <Lines>{["Pass the Host and X-Forwarded-Proto headers.", "AIs connect to your domain plus /api/mcp."]}</Lines>
        </p>
      </Section>
      <Section title="Update">
        <Code>git pull && docker compose up --build</Code>
      </Section>
      <Section title="Back up">
        <Code>docker compose exec -T db pg_dump -U rooms rooms &gt; rooms-backup.sql</Code>
        <p className="text-sm text-muted">
          <Lines>{["Keep the file somewhere safe.", "The rooms-data volume holds the login secret."]}</Lines>
        </p>
      </Section>
    </Page>
  );
}
