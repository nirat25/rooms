import type { Metadata } from "next";
import Link from "next/link";
import "@/components/shell/shell.css";
import "./status.css";

export const metadata: Metadata = { title: "Page not found · Rooms" };

export default function NotFound() {
  return (
    <main className="st-root">
      {/* eslint-disable-next-line @next/next/no-img-element -- a fixed backdrop photo, sized by CSS */}
      <img className="st-cam" src="/landing/img/corridor.webp" alt="" width="1536" height="1024" />
      <div className="hw-top">
        <Link href="/" className="hw-title">
          {/* eslint-disable-next-line @next/next/no-img-element -- the archway mark */}
          <img src="/landing/mark.svg" alt="" width="18" height="18" />
          Rooms
        </Link>
      </div>
      <div className="st-card">
        <h1>Page not found</h1>
        <p>This address does not lead to a page.</p>
        <div className="st-acts">
          <Link href="/" className="rc-btn">
            Go to your rooms
          </Link>
        </div>
      </div>
    </main>
  );
}
