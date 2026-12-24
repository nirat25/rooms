"use client";

/* eslint-disable @next/next/no-html-link-for-pages, @next/next/no-img-element -- a full reload clears the broken state; the backdrop is a fixed photo */
import "@/components/shell/shell.css";
import "./status.css";

/** Never shows the error itself: server messages are not for people. */
export default function ErrorScreen({ unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return (
    <main className="st-root">
      <img className="st-cam" src="/landing/img/corridor.webp" alt="" width="1536" height="1024" />
      <div className="hw-top">
        <a href="/" className="hw-title">
          <img src="/landing/mark.svg" alt="" width="18" height="18" />
          Rooms
        </a>
      </div>
      <div className="st-card">
        <h1>This page did not load</h1>
        <p>Try again in a moment.</p>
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
