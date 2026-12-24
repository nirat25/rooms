import type { FullConfig } from "@playwright/test";

/**
 * Compiles every route before the first test. The dev server reloads all open pages when it compiles a
 * new route, which closes folds and clears forms in the middle of a test, and a first compile can use
 * up a test's time. Production builds do neither. The paths need no real team: a 404 or a redirect
 * still compiles the route.
 */
const ROUTES = [
  "/", "/signin", "/signup", "/new-team", "/invite", "/reset", "/pricing", "/help", "/docs", "/docs/self-host",
  "/design-system", "/oauth/authorize", "/oauth/consent", "/oauth/register", "/oauth/revoke", "/oauth/token",
  "/.well-known/oauth-authorization-server", "/.well-known/oauth-protected-resource",
  "/.well-known/oauth-protected-resource/api/mcp",
  "/api/health", "/api/mcp", "/api/auth/csrf", "/api/rooms/rev", "/api/cron/daily", "/api/waitlist",
  "/r/warm", "/r/warm/md", "/r/warm?format=md",
  "/t/warm", "/t/warm/connect", "/t/warm/tokens", "/t/warm/settings", "/t/warm/export.json",
  "/t/warm/r/warm", "/t/warm/r/warm/decisions.md",
];

export default async function warmUp(config: FullConfig) {
  const origins = [...new Set(config.projects.map((p) => p.use.baseURL).filter((u): u is string => Boolean(u)))];
  await Promise.all(
    origins.map(async (origin) => {
      for (const route of ROUTES) {
        await fetch(origin + route, { redirect: "manual", signal: AbortSignal.timeout(60_000) }).then((r) => r.arrayBuffer(), () => undefined);
      }
    }),
  );
}
