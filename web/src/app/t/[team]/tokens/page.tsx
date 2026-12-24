import "@/components/shell/shell.css";
import "@/components/connect/connect.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TokenForm } from "@/components/TokenForm";
import { VENDOR_LABELS, agentMeta, agentName, shortDate } from "@/lib/mcp-config";
import { loadTeamAccess } from "@/server/access";
import { revokeTokenAction } from "@/server/actions";
import { ConfirmStep, Panel } from "@/ui";

export default async function TokensPage({ params }: { params: Promise<{ team: string }> }) {
  const { team: teamSlug } = await params;
  const t = await loadTeamAccess(teamSlug);
  if (!t) notFound();
  const { store, team, person } = t;
  const agents = (await store.listAgents({ personId: person.id, teamId: team.id })).sort((a, b) => (a.id < b.id ? 1 : -1));

  return (
    <main className="rs-root cn-root" style={{ backgroundImage: "url(/rooms/plates/corridor.jpg)" }}>
      <header className="rs-top">
        <div className="rs-left">
          <h1 className="rs-crumb">
            <span className="rs-crumb-t">
              <Link href={`/t/${team.slug}`} className="rs-crumb-team rs-crumb-link">
                {team.name}
              </Link>
              <span className="rs-crumb-sl" aria-hidden="true">
                /
              </span>
              <span className="rs-crumb-room">Connected AIs</span>
            </span>
          </h1>
        </div>
      </header>

      <div className="rs-stage">
        <Panel
          viewKey="tokens"
          width="var(--pw-connect)"
          height="100%"
          fade
          title="Your connected AIs"
          actions={
            <Link href={`/t/${team.slug}/connect`} className="rm-act">
              Connect another AI
            </Link>
          }
        >
          <article className="cn-sheet" aria-label="Your connected AIs">
            {agents.length === 0 ? (
              <p className="cn-lede">Nothing connected yet. Connect an AI and it appears here.</p>
            ) : (
              <ul className="cn-ais">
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
                <li key={a.id} data-off={a.revokedAt ? "" : undefined}>
                  <div className="min-w-0">
                    <p className="cn-ai-name">{name}</p>
                    <p className="cn-ai-state">{state}</p>
                  </div>
                  {a.revokedAt ? null : (
                    <ConfirmStep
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

            <details className="rc-disclosure cn-fold" data-testid="dev-fold">
              <summary>For developers</summary>
              <h3>Create a token</h3>
              <p className="cn-quiet">One token per AI per machine. It acts as you, in {team.name} only.</p>
              <TokenForm team={team.slug} />
            </details>
          </article>
        </Panel>
      </div>
    </main>
  );
}
