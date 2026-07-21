import { noStore, persistenceErrorResponse, persistenceRepository, sessionAccountId } from "../collab/phase9";

export const dynamic = "force-dynamic";

/** Account-scoped pre-membership inbox. Reads never create an audit event. */
export async function GET() {
  const accountId = await sessionAccountId();
  if (!accountId) return noStore({ error: "unauthorized" }, 401);
  try {
    const invitations = await (await persistenceRepository()).listPendingRoomInvitationCards(accountId);
    return noStore({ success: true, invitations });
  } catch (error) {
    return persistenceErrorResponse(error);
  }
}
