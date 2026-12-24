"use client";

/* eslint-disable @next/next/no-html-link-for-pages -- the root layout failed, so a full reload is the way back */
import { Figtree } from "next/font/google";
import "./globals.css";
import "@/components/shell/shell.css";
import "./status.css";

const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });

/** Replaces the root layout when that layout fails. Never shows the error itself. */
export default function GlobalError({ unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return (
    <html lang="en" className={`${figtree.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <title>Something went wrong · Rooms</title>
        <main className="st-root">
          <div className="hw-top">
            <a href="/" className="hw-title">
              Rooms
            </a>
          </div>
          <div className="st-card">
            <h1>Something went wrong</h1>
            <p>Rooms did not load. Try again in a moment.</p>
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
      </body>
    </html>
  );
}
