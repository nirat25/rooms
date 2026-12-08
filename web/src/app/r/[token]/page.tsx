import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RoomOverview } from "@/components/RoomOverview";
import { Page } from "@/components/ui";
import { BRIEF_NOTICE } from "@rooms/core";
import { loadReadLinkView } from "@/server/read-link";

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
      <p className="text-muted">Read-only view of this room. Add ?format=md to the address for Markdown.</p>
      <p role="note" className="text-sm">
        Notice: {BRIEF_NOTICE}
      </p>
      <RoomOverview view={view} />
    </Page>
  );
}
