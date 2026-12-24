import type { Metadata } from "next";
import Link from "next/link";
import "@/components/shell/shell.css";
import "./status.css";

export const metadata: Metadata = { title: "Page not found · Rooms" };

export default function NotFound() {
  return (
    <main className="st-root">
      <div className="hw-top">
        <Link href="/" className="hw-title">
          Rooms
        </Link>
      </div>
      <div className="st-card">
        <h1>Page not found</h1>
        <p>This address does not lead to a page.</p>
        <div className="st-acts">
          <Link href="/" className="st-btn">
            Go to your rooms
          </Link>
        </div>
      </div>
    </main>
  );
}
