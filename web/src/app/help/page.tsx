import type { Metadata } from "next";
import Link from "next/link";
import { Page, Section, linkClass } from "@/components/ui";
import { CONNECT_EXTRA, CONNECT_VIDEOS, GUIDE_VIDEOS, type HelpVideo } from "@/lib/help-videos";

export const metadata: Metadata = { title: "Help · Rooms" };

function Clip({ v }: { v: HelpVideo }) {
  return (
    <figure id={v.id} className="space-y-2">
      <figcaption className="font-medium">{v.title}</figcaption>
      {/* Silent, one task each, captions in the picture. No autoplay. */}
      <video
        controls
        muted
        playsInline
        preload="none"
        poster={`/help/${v.id}.jpg`}
        src={`/help/${v.id}.mp4`}
        aria-label={v.title}
        className="w-full rounded-lg border border-stone-300 dark:border-stone-700"
      />
    </figure>
  );
}

export default function HelpPage() {
  return (
    <Page title="Help">
      <p>
        <Link href="/" className={linkClass}>
          Back to Rooms
        </Link>
      </p>
      <p className="text-muted">Short silent videos, one task each. The words are in the picture.</p>
      <Section title="Connect your AI">
        <div className="space-y-8">
          {[...Object.values(CONNECT_VIDEOS), ...CONNECT_EXTRA].map((v) => (
            <Clip key={v.id} v={v} />
          ))}
        </div>
      </Section>
      <Section title="Using rooms">
        <div className="space-y-8">
          {GUIDE_VIDEOS.map((v) => (
            <Clip key={v.id} v={v} />
          ))}
        </div>
      </Section>
    </Page>
  );
}
