import type { Metadata } from "next";
import Link from "next/link";
import { CONNECT_VIDEO, GUIDE_VIDEOS, type HelpVideo } from "@/lib/help-videos";
import "@/components/shell/shell.css";
import "./help.css";

export const metadata: Metadata = { title: "Help · Rooms" };

function Clip({ v }: { v: HelpVideo }) {
  return (
    <figure id={v.id}>
      <figcaption>{v.title}</figcaption>
      {/* Silent, one task each, captions in the picture. No autoplay. */}
      <video
        controls
        muted
        playsInline
        preload="none"
        poster={`/help/${v.id}.jpg`}
        src={`/help/${v.id}.mp4`}
        aria-label={v.title}
      />
    </figure>
  );
}

export default function HelpPage() {
  return (
    <main className="help-root">
      <div className="hw-top">
        <Link href="/" className="hw-title">
          Rooms
        </Link>
        <Link href="/" className="help-back">
          Back to Rooms
        </Link>
      </div>
      <div className="help-sheet">
        <h1>Help</h1>
        <p className="help-lead">Short silent videos, one task each. The words are in the picture.</p>
        <h2>Connect your AI</h2>
        <div className="help-list">
          <Clip v={CONNECT_VIDEO} />
        </div>
        <h2>Using rooms</h2>
        <div className="help-list">
          {GUIDE_VIDEOS.map((v) => (
            <Clip key={v.id} v={v} />
          ))}
        </div>
      </div>
    </main>
  );
}
