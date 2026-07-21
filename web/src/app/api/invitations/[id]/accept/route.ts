import { noStore, persistenceErrorResponse, persistenceRepository, revisionConflict, sessionAccountId } from "../../../collab/phase9";

export const dynamic = "force-dynamic";

function expectedRevision(value: unknown): number | null { return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null; }

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const accountId = await sessionAccountId();
  if (!accountId) return noStore({ error: "unauthorized" }, 401);
  const invitationId = (await params).id;
  let body: unknown;
  try { body = await request.json(); } catch { return noStore({ error: "invalid_request" }, 400); }
  const revision = body && typeof body === "object" && !Array.isArray(body) && Object.keys(body).every((key) => key === "expectedRevision") ? expectedRevision((body as { expectedRevision?: unknown }).expectedRevision) : null;
  if (!invitationId || revision === null) return noStore({ error: "invalid_request" }, 400);
  try {
    const result = await (await persistenceRepository()).acceptPendingRoomInvitation({ accountId, invitationId, expectedRevision: revision });
    return result.ok ? noStore({
      success: true,
      revision: result.state.revision,
      // This projection is returned only after direct membership is committed.
      // It contains enough catalog data to open the room, never room content.
      room: {
        id: result.state.documentId,
        workspaceId: result.state.workspaceId,
        title: result.state.title,
        kind: result.state.kind,
        revision: result.state.revision,
      },
    }) : revisionConflict(result.currentRevision);
  } catch (error) { return persistenceErrorResponse(error); }
}
