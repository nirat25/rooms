import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RoomOverview } from "@/components/RoomOverview";
import { Page } from "@/components/ui";
import { BRIEF_NOTICE } from "@rooms/core";
import { loadReadLinkView } from "@/server/read-link";
import { DEMO_TOKEN } from "@/server/demo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Rooms: shared room",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ReadLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await loadReadLinkView(token);
  if (!view) notFound();
  return (
    <Page title={view.roomName}>
      {token === DEMO_TOKEN ? (
        <div role="note" aria-label="Demo room" data-testid="demo-banner" className="rounded-md border border-line px-4 py-3">
          <p className="font-medium">This is a demo room.</p>
          <p className="text-muted">Read-only. Paste the link into any AI.</p>
        </div>
      ) : null}
      <p className="text-muted">Read-only view of this room. Add ?format=md to the address for Markdown.</p>
      <p role="note" className="text-sm">
        Notice: {BRIEF_NOTICE}
      </p>
      <RoomOverview view={view} />
    </Page>
  );
}
