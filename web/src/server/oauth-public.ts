/**
 * Public, dependency-free helpers for "Sign in with Rooms" (R3-T8). Safe to import from
 * server or client code. The Connect page uses `mcpAddress` for the one address people paste.
 */

/** Strip a trailing slash and any path: the origin people reach Rooms at. */
function originOf(base: string): string {
  try {
    return new URL(base).origin;
  } catch {
    return base.replace(/\/+$/, "");
  }
}

/** The MCP address people paste into their AI app: `<origin>/api/mcp`. Pass `NEXTAUTH_URL` (or any page URL). */
export function mcpAddress(base: string): string {
  return `${originOf(base)}/api/mcp`;
}

/** RFC 9728 protected resource metadata for the MCP endpoint. */
export function protectedResourceMetadata(base: string) {
  const origin = originOf(base);
  return {
    resource: mcpAddress(origin),
    authorization_servers: [origin],
    scopes_supported: ["rooms"],
    bearer_methods_supported: ["header"],
    resource_name: "Rooms",
  };
}

/** RFC 8414 authorization server metadata. The issuer is the origin (no path). */
export function authorizationServerMetadata(base: string) {
  const origin = originOf(base);
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/oauth/token`,
    registration_endpoint: `${origin}/oauth/register`,
    revocation_endpoint: `${origin}/oauth/revoke`,
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    revocation_endpoint_auth_methods_supported: ["none"],
    scopes_supported: ["rooms"],
    // The spec prefers Client ID Metadata Documents; Dynamic Client Registration stays for older clients.
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
  };
}
