/* eslint-disable @next/next/no-img-element -- a fixed backdrop photo, sized by CSS */
import Link from "next/link";
import type { ReactNode } from "react";
import "./landing.css";

/**
 * Sign-in and sign-up: the landing's world. Plaster tone, the archway mark, one solid card on a room plate.
 * The forms inside are the app's own (AuthForms); only the frame and the form styles come from here.
 */
export function AuthShell({
  title,
  lines,
  children,
  footer,
  hostButton = true,
}: {
  title: string;
  lines: string[];
  children: ReactNode;
  footer: ReactNode;
  hostButton?: boolean;
}) {
  return (
    <div className="la-a la-auth">
      <nav className={hostButton ? "nav" : "nav solo"} aria-label="Main">
        <Link className="brand" href="/" aria-label="Rooms, home">
          <img src="/landing/mark.svg" alt="" width="26" height="26" />
          Rooms
        </Link>
        {hostButton ? (
          <a className="btn sm" href="/docs/self-host">
            Self-host
          </a>
        ) : null}
      </nav>
      <main className="auth">
        <div className="cam" aria-hidden="true">
          <img src="/landing/img/corridor.webp" alt="" width="1536" height="1024" fetchPriority="high" />
        </div>
        <div className="box">
          <h1>{title}</h1>
          {lines.length > 0 ? (
            <p className="s">
              {lines.map((l) => (
                <span className="l" key={l}>
                  {l}
                </span>
              ))}
            </p>
          ) : null}
          {children}
          <div className="alt">{footer}</div>
        </div>
      </main>
    </div>
  );
}
