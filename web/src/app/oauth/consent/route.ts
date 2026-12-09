import { issueAuthCode } from "@rooms/core";
import { currentPerson } from "@/server/access";
import { checkAuthorizeRequest, isSameOriginPost, redirectBack, verifyConsentToken } from "@/server/oauth";
import { nowIso, publicOrigin, readBody, str } from "@/server/oauth-http";
import { getStore } from "@/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const page = (status: number, title: string, text: string): Response =>
  new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>` +
      `<body style="font:17px system-ui;max-width:32rem;margin:15vh auto;padding:0 1rem"><h1 style="font-size:1.3rem">${title}</h1><p>${text}</p>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );

const go = (url: string): Response => new Response(null, { status: 303, headers: { location: url, "cache-control": "no-store" } });

/**
 * The Allow / Cancel post. Never trusts the form: the whole authorization request is checked again,
 * the person must be signed in, the post must be same-origin and carry the CSRF token bound to this
 * person and this request, and the team must be one the person belongs to.
 */
export async function POST(req: Request): Promise<Response> {
  const origin = publicOrigin(req);
  if (!isSameOriginPost(req, origin)) return page(403, "Request refused", "This form must be sent from Rooms itself.");
  const person = await currentPerson();
  if (!person) return page(401, "Sign in first", "Your Rooms session ended. Go back to your AI app and connect again.");
  const body = await readBody(req, "form");
  if (!body) return page(400, "Request refused", "The request was malformed.");

  const store = await getStore();
  const raw: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(body)) raw[k] = typeof v === "string" ? v : undefined;
  const check = await checkAuthorizeRequest(store, raw, nowIso(), origin);
  if (check.kind === "fatal") return page(400, "This sign-in link does not work", check.message);
  if (check.kind === "redirect-error") {
    return go(redirectBack(check.redirectUri, origin, { error: check.error, error_description: check.description, state: check.state }));
  }
  const { params } = check;
  if (!verifyConsentToken(str(raw.csrf), person.id, params)) {
    return page(403, "Request refused", "This page expired or did not come from Rooms. Go back to your AI app and connect again.");
  }

  if (raw.decision !== "allow") {
    return go(redirectBack(params.redirectUri, origin, { error: "access_denied", error_description: "The person chose Cancel.", state: params.state }));
  }

  const teamId = str(raw.team);
  if (!teamId || !(await store.getMembership(teamId, person.id))) {
    return page(403, "Request refused", "You are not in that team.");
  }
  const issued = await issueAuthCode(
    store,
    { clientId: params.clientId, redirectUri: params.redirectUri, codeChallenge: params.codeChallenge, resource: params.resource, personId: person.id, teamId },
    nowIso(),
  );
  if (!issued.ok) {
    return go(redirectBack(params.redirectUri, origin, { error: issued.error, error_description: issued.description, state: params.state }));
  }
  return go(redirectBack(params.redirectUri, origin, { code: issued.value, state: params.state }));
}
