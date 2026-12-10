"use client";

import { useState } from "react";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

type State = { kind: "idle" } | { kind: "sending" } | { kind: "done" } | { kind: "error"; message: string };

/** The Cloud waitlist: one email field, a hidden honeypot, short states. Posts to /api/waitlist. */
export function CloudForm() {
  const [state, setState] = useState<State>({ kind: "idle" });

  if (state.kind === "done") {
    return (
      <div className="cf">
        <p className="thanks" role="status">
          Thanks. One email, when it&apos;s ready.
        </p>
      </div>
    );
  }

  return (
    <div className="cf">
      <form
        id="cloud-form"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const email = String(fd.get("email") ?? "").trim();
          if (!EMAIL.test(email)) {
            setState({ kind: "error", message: "Enter a valid email." });
            return;
          }
          setState({ kind: "sending" });
          try {
            const res = await fetch("/api/waitlist", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ email, website: String(fd.get("website") ?? "") }),
            });
            if (res.ok) {
              setState({ kind: "done" });
              return;
            }
            const body = (await res.json().catch(() => null)) as { error?: string } | null;
            setState({ kind: "error", message: body?.error ?? "Something went wrong. Try again." });
          } catch {
            setState({ kind: "error", message: "Something went wrong. Try again." });
          }
        }}
      >
        <label htmlFor="cloud-email">Email</label>
        <input
          id="cloud-email"
          type="email"
          name="email"
          placeholder="you@yourteam.com"
          autoComplete="email"
          required
          aria-invalid={state.kind === "error" ? true : undefined}
          aria-describedby={state.kind === "error" ? "cloud-error" : "cloud-privacy"}
        />
        {/* Honeypot: a person never sees it. Off-screen rather than display:none, which some bots skip. */}
        <div className="hp" aria-hidden="true">
          <label htmlFor="cloud-website">Website</label>
          <input id="cloud-website" type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
        </div>
        <button className="btn ghost" type="submit" disabled={state.kind === "sending"}>
          {state.kind === "sending" ? "Sending" : "Tell me when"}
        </button>
      </form>
      {state.kind === "error" ? (
        <p className="err" id="cloud-error" role="alert">
          {state.message}
        </p>
      ) : (
        <p className="priv" id="cloud-privacy">
          We email you once when Cloud opens.
        </p>
      )}
    </div>
  );
}
