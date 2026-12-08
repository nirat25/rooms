import Link from "next/link";
import { notFound } from "next/navigation";
import { canManageTeam } from "@rooms/core";
import { ActionForm } from "@/components/ActionForm";
import { Field, Page, Section, linkClass } from "@/components/ui";
import { loadTeamAccess } from "@/server/access";
import { addTeamMemberAction, createRoomAction } from "@/server/actions";

export default async function TeamPage({ params }: { params: Promise<{ team: string }> }) {
  const { team: teamSlug } = await params;
  const t = await loadTeamAccess(teamSlug);
  if (!t) notFound();
  const { store, team, person, membership } = t;
  const isOwner = canManageTeam(membership, team.id);

  const allRooms = await store.listRooms(team.id);
  const rooms = [];
  for (const r of allRooms) {
    if (isOwner || (await store.isRoomMember(r.id, person.id))) rooms.push(r);
  }
  const members = [];
  for (const m of await store.listMemberships({ teamId: team.id })) {
    const p = await store.getPerson(m.personId);
    if (p) members.push({ ...p, role: m.role });
  }

  return (
    <Page title={team.name}>
      <Section title="Rooms">
        {rooms.length === 0 ? (
          <p className="text-muted">No rooms yet. Create the first one below.</p>
        ) : (
          <ul className="space-y-2">
            {rooms.map((r) => (
              <li key={r.id}>
                <Link href={`/t/${team.slug}/r/${r.slug}`} className={linkClass}>
                  {r.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <h3 className="pt-2 font-medium">Create a room</h3>
        <ActionForm action={createRoomAction} submitLabel="Create room">
          <input type="hidden" name="team" value={team.slug} />
          <Field label="Room name" name="name" hint="One room per project." />
        </ActionForm>
      </Section>

      <Section title="Team members">
        <ul className="space-y-1">
          {members.map((m) => (
            <li key={m.id}>
              {m.name} <span className="text-muted">({m.email}{m.role === "owner" ? ", owner" : ""})</span>
            </li>
          ))}
        </ul>
        {isOwner ? (
          <>
            <h3 className="pt-2 font-medium">Add a person</h3>
            <ActionForm action={addTeamMemberAction} submitLabel="Add to team">
              <input type="hidden" name="team" value={team.slug} />
              <Field label="Email of an existing account" name="email" type="email" autoComplete="off" />
            </ActionForm>
          </>
        ) : null}
      </Section>

      <Section title="AI access">
        <p>
          <Link href={`/t/${team.slug}/tokens`} className={linkClass}>
            Agent tokens
          </Link>{" "}
          connect your AIs to this team.
        </p>
      </Section>
    </Page>
  );
}
