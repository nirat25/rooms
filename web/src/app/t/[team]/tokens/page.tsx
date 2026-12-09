import Link from "next/link";
import { notFound } from "next/navigation";
import { TokenForm } from "@/components/TokenForm";
import { Page, Section, linkClass, quietButtonClass } from "@/components/ui";
import { VENDOR_LABELS, createdFromId } from "@/lib/mcp-config";
import { loadTeamAccess } from "@/server/access";
import { revokeTokenAction } from "@/server/actions";

export default async function TokensPage({ params }: { params: Promise<{ team: string }> }) {
  const { team: teamSlug } = await params;
  const t = await loadTeamAccess(teamSlug);
  if (!t) notFound();
  const { store, team, person } = t;
  const agents = (await store.listAgents({ personId: person.id, teamId: team.id })).sort((a, b) => (a.id < b.id ? 1 : -1));

  return (
    <Page title="Agent tokens">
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

      <Section title="Create a token">
        <p className="text-muted">One token per AI per machine. It acts as you, in {team.name} only.</p>
        <TokenForm team={team.slug} />
      </Section>

      <Section title="Your tokens">
        {agents.length === 0 ? (
          <p className="text-muted">No tokens yet.</p>
        ) : (
          <ul className="space-y-3">
            {agents.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-300 pb-3 dark:border-stone-700">
                <div>
                  <p className="font-medium">{a.label}</p>
                  <p className="text-sm text-muted">
                    {VENDOR_LABELS[a.vendor]} on {a.machine} · {a.revokedAt ? `revoked ${a.revokedAt.slice(0, 10)}` : "active"}
                    {createdFromId(a.id) ? ` · created ${createdFromId(a.id)}` : ""}
                  </p>
                </div>
                {a.revokedAt ? null : (
                  <form action={revokeTokenAction}>
                    <input type="hidden" name="team" value={team.slug} />
                    <input type="hidden" name="agentId" value={a.id} />
                    <button type="submit" className={quietButtonClass} aria-label={`Revoke ${a.label}`}>
                      Revoke
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </Page>
  );
}
