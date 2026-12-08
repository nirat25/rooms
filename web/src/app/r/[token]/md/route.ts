import { renderRoomMarkdown } from "@/lib/room-view";
import { loadReadLinkView } from "@/server/read-link";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** `/r/<token>?format=md` is rewritten here (see next.config.ts). */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await loadReadLinkView(token);
  const headers = { "X-Robots-Tag": "noindex", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
  if (!view) {
    return new Response("Not found.\n", { status: 404, headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" } });
  }
  return new Response(renderRoomMarkdown(view, new Date().toISOString()), {
    headers: { ...headers, "Content-Type": "text/markdown; charset=utf-8" },
  });
}
