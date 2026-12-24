import { getStore } from "@/server/store";

export const dynamic = "force-dynamic";

const TIMEOUT_MS = 3000;

/** One trivial read. A hung database counts as down. */
async function databaseAnswers(): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const read = async () => {
    const store = await getStore();
    await store.getTeamBySlug("health-check");
    return true;
  };
  const late = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), TIMEOUT_MS);
  });
  try {
    return await Promise.race([read(), late]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET() {
  const db = await databaseAnswers();
  return Response.json({ ok: true, db }, { status: db ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
