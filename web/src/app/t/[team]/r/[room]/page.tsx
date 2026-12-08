import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { Page, Section, inputClass, linkClass } from "@/components/ui";
import { VENDOR_LABELS } from "@/lib/mcp-config";
import { describeEvent } from "@/lib/timeline";
import { loadRoomAccess } from "@/server/access";
import { addRoomMemberAction } from "@/server/actions";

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

  const events = await store.timeline({ roomId: room.id, order: "desc", limit: 100 });
  const names = new Map(teamPeople.map((p) => [p.id, p.name]));
  const entries = [];
  for (const e of events) {
    const agent = e.author.agentId ? await store.getAgent(e.author.agentId) : null;
    entries.push({ e, agent, ...describeEvent(e) });
  }

  return (
    <Page title={room.name}>
      <p>
        <Link href={`/t/${team.slug}`} className={linkClass}>
          Back to {team.name}
        </Link>
      </p>

      <Section title="Timeline">
        {entries.length === 0 ? (
          <p className="text-muted">Nothing here yet. Connect an AI and post the first item.</p>
        ) : (
          <ol className="space-y-4">
            {entries.map(({ e, agent, verb, subject }) => (
              <li key={e.id} className="border-b border-stone-300 pb-3 dark:border-stone-700">
                <p>
                  <strong>{names.get(e.author.personId) ?? "Unknown person"}</strong>
                  {agent ? (
                    <span className="text-muted">
                      {" "}
                      via {VENDOR_LABELS[agent.vendor]} on {agent.machine}
                    </span>
                  ) : null}{" "}
                  {verb}
                </p>
                {subject ? <p className="mt-1 whitespace-pre-wrap break-words">{subject}</p> : null}
                <p className="mt-1 text-sm text-muted">
                  <time dateTime={e.at}>{new Date(e.at).toUTCString()}</time>
                </p>
              </li>
            ))}
          </ol>
        )}
      </Section>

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
    </Page>
  );
}
