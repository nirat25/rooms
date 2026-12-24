import Link from "next/link";
import { notFound } from "next/navigation";
import { TokenForm } from "@/components/TokenForm";
import { Page, Section, linkClass } from "@/components/ui";
import { VENDOR_LABELS, agentMeta, agentName, shortDate } from "@/lib/mcp-config";
import { loadTeamAccess } from "@/server/access";
import { revokeTokenAction } from "@/server/actions";
import { ConfirmStep } from "@/ui";

export default async function TokensPage({ params }: { params: Promise<{ team: string }> }) {
  const { team: teamSlug } = await params;
  const t = await loadTeamAccess(teamSlug);
  if (!t) notFound();
  const { store, team, person } = t;
  const agents = (await store.listAgents({ personId: person.id, teamId: team.id })).sort((a, b) => (a.id < b.id ? 1 : -1));

  return (
    <Page title="Your connected AIs">
      <p>
        <Link href={`/t/${team.slug}`} className={linkClass}>
          Back to {team.name}
        </Link>
      </p>

      <p>
        <Link href={`/t/${team.slug}/connect`} className={linkClass}>
          Connect another AI
        </Link>{" "}
        walks you through the setup step by step.
      </p>

      <Section title="Connected apps">
        {agents.length === 0 ? (
          <p className="text-muted">Nothing connected yet. Connect an AI and it appears here.</p>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {agents.map((a) => {
              const m = agentMeta(a);
              const name = agentName(a);
              const when = m.createdAt ? shortDate(m.createdAt) : null;
              const plain = `${VENDOR_LABELS[a.vendor]} on ${a.machine}`;
              // A custom label is the title; the plain "app on machine" goes in the second line.
              const lead = m.source === "token" && name !== plain ? `${plain} · ` : "";
              const state = lead + (a.revokedAt
                ? `disconnected ${shortDate(a.revokedAt)}`
                : `${m.source === "oauth" ? "connected" : "created"}${when ? ` ${when}` : ""} · ${m.lastUsedAt ? `Used ${shortDate(m.lastUsedAt)}` : "Not used yet"}`);
              return (
                <li key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 py-3">
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <p className={`text-[17px] font-semibold ${a.revokedAt ? "text-muted" : ""}`}>{name}</p>
                    <p className="text-sm text-muted">{state}</p>
                  </div>
                  {a.revokedAt ? null : (
                    // Open, the question takes the whole row under the name.
                    <ConfirmStep
                      className="has-[[aria-expanded=true]]:col-span-2"
                      label={
                        <>
                          Disconnect<span className="rc-sr"> {name}</span>
                        </>
                      }
                      title={`Disconnect ${name}?`}
                      detail="It can no longer read or post. What it already posted stays."
                      confirmLabel="Disconnect this AI"
                      action={revokeTokenAction}
                    >
                      <input type="hidden" name="team" value={team.slug} />
                      <input type="hidden" name="agentId" value={a.id} />
                    </ConfirmStep>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title="Create a token (for developers)">
        <p className="text-muted">One token per AI per machine. It acts as you, in {team.name} only.</p>
        <TokenForm team={team.slug} />
      </Section>
    </Page>
  );
}
