import type { ReactNode } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { linkClass } from "@/components/ui";
import { CopyButton } from "@/ui/controls";
import "@/components/shell/shell.css";
import "../help/help.css";
import "./docs.css";

/**
 * The address of this instance, read from the request, so every instance shows its own MCP address.
 * Behind a proxy the forwarded headers win. An instance with NEXTAUTH_URL set and no proxy headers falls back to it.
 */
export async function requestOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return (process.env.NEXTAUTH_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  const first = (v: string) => v.split(",")[0].trim();
  const forwardedProto = h.get("x-forwarded-proto");
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(first(host));
  const proto = forwardedProto ? first(forwardedProto) : local ? "http" : "https";
  return `${proto}://${first(host)}`;
}

export const mcpAddress = (origin: string) => `${origin}/api/mcp`;

/** One sentence per line. */
export function Lines({ children }: { children: string[] }) {
  return (
    <>
      {children.map((l) => (
        <span key={l} className="block">
          {l}
        </span>
      ))}
    </>
  );
}

/** A line to copy: it scrolls inside its own box, with Copy beside it. */
export function Code({ children, label }: { children: string; label?: string }) {
  return (
    <div className="docs-code">
      <pre tabIndex={0} aria-label={label}>
        <code>{children}</code>
      </pre>
      <CopyButton text={children} aria-label={label ? `Copy ${label}` : undefined} />
    </div>
  );
}

export type Step = { lines: string[]; code?: string };

export function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="docs-steps">
      {steps.map((s) => (
        <li key={s.lines.join("|")}>
          <Lines>{s.lines}</Lines>
          {s.code ? <Code>{s.code}</Code> : null}
        </li>
      ))}
    </ol>
  );
}

/** The docs on Help's sheet: the title pill, the two pages, then the sections. */
export function DocsPage({ title, here, children }: { title: string; here: "connect" | "self-host"; children: ReactNode }) {
  const item = (href: string, label: string, on: boolean) =>
    on ? (
      <span aria-current="page">{label}</span>
    ) : (
      <Link href={href} className={linkClass}>
        {label}
      </Link>
    );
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
      <div className="help-sheet docs-sheet">
        <h1>{title}</h1>
        <nav aria-label="Docs" className="docs-nav">
          {item("/docs", "Connect your AI", here === "connect")}
          {item("/docs/self-host", "Self-host", here === "self-host")}
        </nav>
        {children}
      </div>
    </main>
  );
}

export function Section({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section id={id}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export function Note({ children }: { children: string[] }) {
  return (
    <p className="docs-note">
      <Lines>{children}</Lines>
    </p>
  );
}
