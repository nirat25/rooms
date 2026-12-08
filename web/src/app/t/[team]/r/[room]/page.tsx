import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { AutoRefresh } from "@/components/AutoRefresh";
import { ReadLinkForm } from "@/components/ReadLinkForm";
import { RoomOverview } from "@/components/RoomOverview";
import { Page, Section, inputClass, linkClass, quietButtonClass } from "@/components/ui";
import { buildRoomView } from "@/lib/room-view";
import { loadRoomAccess } from "@/server/access";
import { addRoomMemberAction, revokeReadLinkAction } from "@/server/actions";
import { loadRoomSnapshot } from "@/server/room-data";

export const dynamic = "force-dynamic";

export default async function RoomPage({ params }: { params: Promise<{ team: string; room: string }> }) {
  const { team: teamSlug, room: roomSlug } = await params;
  const r = await loadRoomAccess(teamSlug, roomSlug, "read");
  if (!r) notFound();
  const { store, team, room } = r;

  const roomMemberIds = new Set((await store.listRoomMembers(room.id)).map((m) => m.personId));
  const teamPeople = [];
  for (const m of await store.listMemberships({ teamId: team.id })) {
    const p = await store.getPerson(m.personId);
    if (p) teamPeople.push(p);
  }
  const members = teamPeople.filter((p) => roomMemberIds.has(p.id));
  const addable = teamPeople.filter((p) => !roomMemberIds.has(p.id));

  const view = buildRoomView(await loadRoomSnapshot(store, room));
  const readLinks = (await store.listReadLinks(room.id)).sort((x, y) => (x.createdAt < y.createdAt ? 1 : -1));
  // Only room members manage read links.
  const canShare = roomMemberIds.has(r.person.id);

  return (
    <Page title={room.name}>
      <p>
        <Link href={`/t/${team.slug}`} className={linkClass}>
          Back to {team.name}
        </Link>
      </p>

      <AutoRefresh />
      <RoomOverview view={view} />

      <Section title="Room members">
        <ul className="space-y-1">
          {members.map((m) => (
            <li key={m.id}>{m.name}</li>
          ))}
        </ul>
        {addable.length > 0 ? (
          <ActionForm action={addRoomMemberAction} submitLabel="Add to room">
            <input type="hidden" name="team" value={team.slug} />
            <input type="hidden" name="room" value={room.slug} />
            <div className="space-y-1">
              <label htmlFor="personId" className="block text-sm font-medium">
                Add a team member to this room
              </label>
              <select id="personId" name="personId" required className={inputClass} defaultValue="">
                <option value="" disabled>
                  Choose a person
                </option>
                {addable.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.email})
                  </option>
                ))}
              </select>
            </div>
          </ActionForm>
        ) : (
          <p className="text-muted">Everyone in the team is in this room.</p>
        )}
      </Section>

      {canShare ? (
        <Section title="Read links">
          <p className="text-muted">A read link lets anyone who has it read this room, signed out, until you revoke it.</p>
          <ReadLinkForm team={team.slug} room={room.slug} />
          {readLinks.length === 0 ? (
            <p className="text-muted">No read links yet.</p>
          ) : (
            <ul className="space-y-3">
              {readLinks.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-300 pb-3 dark:border-stone-700">
                  <p className="text-sm">
                    Created <time dateTime={l.createdAt}>{new Date(l.createdAt).toUTCString()}</time> ·{" "}
                    {l.revokedAt ? `revoked ${l.revokedAt.slice(0, 10)}` : "active"}
                  </p>
                  {l.revokedAt ? null : (
                    <form action={revokeReadLinkAction}>
                      <input type="hidden" name="team" value={team.slug} />
                      <input type="hidden" name="room" value={room.slug} />
                      <input type="hidden" name="linkId" value={l.id} />
                      <button type="submit" className={quietButtonClass} aria-label={`Revoke read link created ${l.createdAt}`}>
                        Revoke
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Section>
      ) : null}
    </Page>
  );
}
