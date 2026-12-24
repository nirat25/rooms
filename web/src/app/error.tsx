"use client";

/* eslint-disable @next/next/no-html-link-for-pages -- a full reload clears the broken state */
import "@/components/shell/shell.css";
import "./status.css";

/** Never shows the error itself: server messages are not for people. */
export default function ErrorScreen({ unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return (
    <main className="st-root">
      <div className="hw-top">
        <a href="/" className="hw-title">
          Rooms
        </a>
      </div>
      <div className="st-card">
        <h1>Something went wrong</h1>
        <p>This page did not load. Try again in a moment.</p>
        <div className="st-acts">
          <button type="button" className="st-btn" onClick={() => unstable_retry()}>
            Try again
          </button>
          <a href="/" className="st-btn quiet">
            Go to your rooms
          </a>
        </div>
      </div>
    </main>
  );
}
