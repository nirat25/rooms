import { timingSafeEqual } from "node:crypto";
import { sha256Hex, type Store, type TeamInvite } from "@rooms/core";
import { audit } from "./audit";

/** The pending invite whose link secret was presented, if any. */
export async function matchInvite(invites: TeamInvite[], secret: string): Promise<TeamInvite | undefined> {
  if (!secret) return undefined;
  const got = Buffer.from(await sha256Hex(secret));
  return invites.find((inv) => {
    const want = Buffer.from(inv.tokenHash ?? "");
    return want.length === got.length && timingSafeEqual(want, got);
  });
}

/** Puts a person into the invite's team and rooms, then uses the invite up. Call only after matchInvite. */
export async function acceptInvite(store: Store, invite: TeamInvite, personId: string): Promise<void> {
  if (await store.getTeam(invite.teamId)) {
    if (!(await store.getMembership(invite.teamId, personId))) {
      await store.putMembership({ teamId: invite.teamId, personId, role: "member" });
      await audit(store, invite.teamId, personId, "member.joined");
    }
    for (const roomId of invite.roomIds) {
      const room = await store.getRoom(roomId);
      if (room && room.teamId === invite.teamId && !room.archivedAt) {
        await store.addRoomMember({ roomId: room.id, personId });
      }
    }
  }
  await store.deleteTeamInvite(invite.teamId, invite.email);
}
