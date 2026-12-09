import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { currentPerson } from "@/server/access";
import { checkAuthorizeRequest, consentToken, redirectBack } from "@/server/oauth";
import { getStore } from "@/server/store";
import { GlassButton } from "@/ui";
import { SignOutButton } from "@/components/AuthForms";
import { OAuthSignIn } from "./OAuthSignIn";
import "../consent.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Allow access · Rooms", robots: { index: false } };

async function origin(): Promise<string> {
  const env = process.env.NEXTAUTH_URL;
  if (env) {
    try {
      return new URL(env).origin;
    } catch {
      /* fall through */
    }
  }
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost"}`;
}

const isLocal = (u: URL) => u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "[::1]";

/** Where the app will send the person back to, in plain words. */
function returnsTo(uri: string): string {
  try {
    const u = new URL(uri);
    if (isLocal(u)) return "an app on this computer";
    return u.protocol === "https:" || u.protocol === "http:" ? u.host : `${u.protocol}//${u.host}`;
  } catch {
    return "the app";
  }
}

/**
 * The site an app belongs to, shown beside its name so a fake "Claude" from another site is easy to spot.
 * An app with a metadata document is known by that document's host; a self-registered app by the host it
 * returns to. Null when it runs on this computer (nothing to compare).
 */
function homeHost(client: { id: string; method: "dcr" | "cimd"; redirectUris: string[] }): string | null {
  try {
    const u = new URL(client.method === "cimd" ? client.id : (client.redirectUris[0] ?? ""));
    return isLocal(u) ? null : u.host;
  } catch {
    return null;
  }
}

/** The app's name with where it comes from. */
function Who({ name, host }: { name: string; host: string | null }) {
  return (
    <p className="oc-who">
      <b>{name}</b> <span>{host ? `from ${host}` : "runs on this computer"}</span>
    </p>
  );
}

/** The Rooms card over a softly blurred room photo. The card's top line is the wordmark and, when signed in, who you are. */
function Sheet({ children, who }: { children: ReactNode; who?: string }) {
  return (
    <main className="oc-floor">
      <div className="oc-photo" aria-hidden="true" />
      <div className="oc-sheet">
        <div className="oc-top">
          <span className="oc-mark">Rooms</span>
          {who ? (
            <span className="oc-user">
              {who} <span aria-hidden="true">·</span> <SignOutButton className="oc-signout" />
            </span>
          ) : null}
        </div>
        {children}
      </div>
    </main>
  );
}

export default async function AuthorizePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const store = await getStore();
  const base = await origin();
  const check = await checkAuthorizeRequest(store, raw, new Date().toISOString(), base);

  if (check.kind === "fatal") {
    return (
      <Sheet>
        <h1 className="oc-title">This sign-in link does not work</h1>
        <p className="oc-meta">{check.message} Nothing was shared. Go back to your AI app and try again.</p>
      </Sheet>
    );
  }
  if (check.kind === "redirect-error") {
    redirect(redirectBack(check.redirectUri, base, { error: check.error, error_description: check.description, state: check.state }));
  }

  const { client, params } = check;
  const person = await currentPerson();
  const host = homeHost(client);
  // The request itself, so sign-up can bring the person back to it.
  const query = new URLSearchParams(Object.entries(raw).flatMap(([k, v]) => (typeof v === "string" ? [[k, v] as [string, string]] : []))).toString();

  if (!person) {
    return (
      <Sheet>
        <h1 className="oc-title">Sign in to Rooms to continue</h1>
        <Who name={client.name} host={host} />
        <p className="oc-meta">{client.name} asks to use your rooms. Sign in first; you choose what to allow on the next step.</p>
        <OAuthSignIn />
        <p className="oc-meta oc-after">
          No account yet?{" "}
          <Link href={`/signup?next=${encodeURIComponent(`/oauth/authorize?${query}`)}`} className="oc-link">
            Create one
          </Link>
          . You come back to this page afterwards.
        </p>
      </Sheet>
    );
  }

  const memberships = await store.listMemberships({ personId: person.id });
  const teams = (await Promise.all(memberships.map((m) => store.getTeam(m.teamId)))).filter((t) => t !== null);

  if (teams.length === 0) {
    return (
      <Sheet>
        <h1 className="oc-title">You are not in a team yet</h1>
        <p className="oc-meta">
          <Link href="/new-team" className="oc-link">
            Create a team
          </Link>{" "}
          first, then connect {client.name} again.
        </p>
      </Sheet>
    );
  }

  const csrf = consentToken(person.id, params);
  const single = teams.length === 1 ? teams[0]! : null;
  return (
    <Sheet who={person.name}>
      <h1 className="oc-title">{single ? `Let ${client.name} use your rooms at ${single.name}?` : `Let ${client.name} use your rooms?`}</h1>
      <Who name={client.name} host={host} />
      <ul className="oc-list">
        <li>It can read the rooms you are in, and post messages, tasks, evidence and decisions there.</li>
        <li>Everything it posts shows your name and {client.name}.</li>
        <li>It cannot see people-only rooms.</li>
      </ul>
      <p className="oc-meta">
        Then you go back to {returnsTo(params.redirectUri)}. You can disconnect it any time under{" "}
        {single ? (
          <Link href={`/t/${single.slug}/tokens`} className="oc-link">
            Connected apps
          </Link>
        ) : (
          "Connected apps"
        )}
        {single ? "" : " in each team"}.
      </p>
      <form method="post" action="/oauth/consent">
        <input type="hidden" name="response_type" value="code" />
        <input type="hidden" name="client_id" value={params.clientId} />
        <input type="hidden" name="redirect_uri" value={params.redirectUri} />
        <input type="hidden" name="code_challenge" value={params.codeChallenge} />
        <input type="hidden" name="code_challenge_method" value="S256" />
        <input type="hidden" name="resource" value={params.resource} />
        {params.state !== undefined ? <input type="hidden" name="state" value={params.state} /> : null}
        <input type="hidden" name="csrf" value={csrf} />
        {teams.length > 1 ? (
          <fieldset className="oc-teams">
            <legend>Which team?</legend>
            {teams.map((t, i) => (
              <label key={t.id} className="oc-team">
                <input type="radio" name="team" value={t.id} defaultChecked={i === 0} required />
                {t.name}
              </label>
            ))}
          </fieldset>
        ) : (
          <input type="hidden" name="team" value={teams[0]!.id} />
        )}
        <div className="oc-actions">
          <GlassButton type="submit" name="decision" value="allow" variant="primary">
            Allow
          </GlassButton>
          <GlassButton type="submit" name="decision" value="deny" variant="secondary" formNoValidate>
            Cancel
          </GlassButton>
        </div>
      </form>
    </Sheet>
  );
}
