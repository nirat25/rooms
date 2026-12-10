import type { ReactNode } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { linkClass } from "@/components/ui";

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

export function Code({ children, label }: { children: string; label?: string }) {
  return (
    <pre
      tabIndex={0}
      aria-label={label}
      className="overflow-x-auto whitespace-pre-wrap break-all rounded-md border border-stone-300 px-3 py-2 font-mono text-sm dark:border-stone-700"
    >
      <code>{children}</code>
    </pre>
  );
}

export type Step = { lines: string[]; code?: string };

export function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="list-decimal space-y-3 pl-6">
      {steps.map((s) => (
        <li key={s.lines.join("|")} className="space-y-2">
          <Lines>{s.lines}</Lines>
          {s.code ? <Code>{s.code}</Code> : null}
        </li>
      ))}
    </ol>
  );
}

export function DocsNav({ here }: { here: "connect" | "self-host" }) {
  const item = (href: string, label: string, on: boolean) =>
    on ? (
      <span aria-current="page" className="font-medium">
        {label}
      </span>
    ) : (
      <Link href={href} className={linkClass}>
        {label}
      </Link>
    );
  return (
    <nav aria-label="Docs" className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {item("/docs", "Connect your AI", here === "connect")}
      {item("/docs/self-host", "Self-host", here === "self-host")}
    </nav>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted">{children}</p>;
}
