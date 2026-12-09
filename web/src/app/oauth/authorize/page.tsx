import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { currentPerson } from "@/server/access";
import { checkAuthorizeRequest, consentToken, redirectBack } from "@/server/oauth";
import { getStore } from "@/server/store";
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

/** Where the app will send the person back to, in plain words. */
function returnsTo(uri: string): string {
  try {
    const u = new URL(uri);
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "[::1]") return "an app on this computer";
    return u.protocol === "https:" || u.protocol === "http:" ? u.host : `${u.protocol}//${u.host}`;
  } catch {
    return "the app";
  }
}

function Sheet({ children }: { children: ReactNode }) {
  return (
    <main className="oc-floor">
      <div className="oc-sheet">{children}</div>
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

  if (!person) {
    return (
      <Sheet>
        <p className="oc-app">{client.name}</p>
        <h1 className="oc-title">Sign in to Rooms to continue</h1>
        <p className="oc-meta">{client.name} asks to use your rooms. Sign in first; you choose what to allow on the next step.</p>
        <OAuthSignIn />
        <p className="oc-meta" style={{ marginTop: 16 }}>
          No account yet?{" "}
          <Link href="/signup" className="oc-link">
            Create one
          </Link>
          , then connect again from your AI app.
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
  const where = teams.length === 1 ? teams[0]!.name : "the team you pick";
  return (
    <Sheet>
      <p className="oc-app">{client.name}</p>
      <h1 className="oc-title">
        {client.name} wants to read and post in your rooms at {where}, signed as you · {client.name}.
      </h1>
      <ul className="oc-list">
        <li>It can read the rooms you are in, and post messages, tasks, evidence and decisions there.</li>
        <li>Everything it posts shows your name and {client.name}.</li>
        <li>It cannot see people-only rooms.</li>
      </ul>
      <p className="oc-meta">
        After you choose, you return to {returnsTo(params.redirectUri)}. You can stop it any time from the Agent tokens page of the team.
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
          <button type="submit" name="decision" value="allow" className="oc-btn oc-btn-primary">
            Allow
          </button>
          <button type="submit" name="decision" value="deny" className="oc-btn" formNoValidate>
            Cancel
          </button>
        </div>
      </form>
      <p className="oc-meta" style={{ marginTop: 16 }}>
        Signed in as {person.name}.
      </p>
    </Sheet>
  );
}
