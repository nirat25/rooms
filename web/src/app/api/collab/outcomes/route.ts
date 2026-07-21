import { noStore, persistenceErrorResponse, persistenceRepository, requiredString, sessionAccountId } from "../phase9";

export const dynamic = "force-dynamic";

/** Direct-member-only, privacy-safe outcome projection. Listing this data is not audited. */
export async function GET(request: Request) {
  const accountId = await sessionAccountId();
  if (!accountId) return noStore({ error: "unauthorized" }, 401);
  const documentId = requiredString(new URL(request.url).searchParams.get("documentId"));
  if (!documentId) return noStore({ error: "invalid_request" }, 400);
  try {
    const outcome = await (await persistenceRepository()).readRoomOutcomes(accountId, documentId);
    // Do not disclose document existence or type to a non-member.
    if (!outcome) return noStore({ error: "forbidden" }, 403);
    return noStore(outcome);
  } catch (error) {
    return persistenceErrorResponse(error);
  }
}
