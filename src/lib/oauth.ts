import { all, nowIso, one, run, uid } from "./db";

/**
 * Sign-in for the Claude connector (OAuth 2.1 with PKCE and dynamic client registration,
 * which is what claude.ai custom connectors use). Only the admin password can approve.
 * Codes and tokens are random and stored only as SHA-256 hashes.
 */

export const SCOPE = "argus";
const CODE_TTL_MS = 5 * 60 * 1000;
const ACCESS_TTL_S = 60 * 60; // 1 hour; Claude refreshes on its own
const REFRESH_TTL_MS = 90 * 86400000; // 90 days, renewed on every refresh

export function originOf(req: Request) {
  const h = req.headers;
  const host = h.get("x-forwarded-host") || h.get("host") || new URL(req.url).host;
  const proto = h.get("x-forwarded-proto")?.split(",")[0] || (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${proto}://${host}`;
}

export const mcpUrl = (origin: string) => `${origin}/api/mcp`;
export const resourceMetadataUrl = (origin: string) => `${origin}/.well-known/oauth-protected-resource/api/mcp`;

export function authServerMetadata(origin: string) {
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/api/oauth/token`,
    registration_endpoint: `${origin}/api/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: [SCOPE],
  };
}

export function protectedResourceMetadata(origin: string) {
  return {
    resource: mcpUrl(origin),
    authorization_servers: [origin],
    scopes_supported: [SCOPE],
    bearer_methods_supported: ["header"],
    resource_name: "Argus",
  };
}

export async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function b64url(bytes: Uint8Array) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function randomToken(bytes = 32) {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

async function s256(verifier: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return b64url(new Uint8Array(buf));
}

/* ---------- Redirect URIs ---------- */

const LOOPBACK = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/.*)?$/i;

/** Only Claude's own callbacks and local loopback addresses (Claude Code, local testing). */
export function allowedRedirect(uri: string) {
  if (LOOPBACK.test(uri)) return true;
  try {
    const u = new URL(uri);
    return u.protocol === "https:" && ["claude.ai", "claude.com"].includes(u.hostname);
  } catch {
    return false;
  }
}

/** Exact match, except loopback addresses match on any port (RFC 8252). */
export function redirectMatches(registered: string[], uri: string) {
  if (registered.includes(uri)) return true;
  const strip = (s: string) => s.replace(/^(http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])):\d+/i, "$1");
  return LOOPBACK.test(uri) && registered.some((r) => LOOPBACK.test(r) && strip(r) === strip(uri));
}

/* ---------- Clients ---------- */

export type OAuthClient = { client_id: string; name: string | null; redirect_uris: string; created_at: string };

export async function registerClient(body: { redirect_uris?: unknown; client_name?: unknown }) {
  const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris.filter((u): u is string => typeof u === "string") : [];
  if (!uris.length) return { error: "invalid_redirect_uri", error_description: "redirect_uris is required" } as const;
  const bad = uris.find((u) => !allowedRedirect(u));
  if (bad) return { error: "invalid_redirect_uri", error_description: `Redirect URI not allowed: ${bad}` } as const;
  const id = `argus_${randomToken(18)}`;
  const name = typeof body.client_name === "string" ? body.client_name.slice(0, 100) : "MCP client";
  await run(`INSERT INTO oauth_clients(client_id, name, redirect_uris, created_at) VALUES(?,?,?,?)`, [id, name, JSON.stringify(uris), nowIso()]);
  // Claude registers a fresh client on every new connection; drop old ones that never got a token.
  await run(`DELETE FROM oauth_clients WHERE created_at < ? AND client_id NOT IN (SELECT DISTINCT client_id FROM oauth_tokens)`, [new Date(Date.now() - 7 * 86400000).toISOString()]);
  return {
    client_id: id,
    client_id_issued_at: Math.floor(Date.now() / 1000),
    client_name: name,
    redirect_uris: uris,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  };
}

export async function getClient(id: string) {
  const c = await one<OAuthClient>(`SELECT * FROM oauth_clients WHERE client_id = ?`, [id]);
  return c ? { ...c, uris: JSON.parse(c.redirect_uris || "[]") as string[] } : null;
}

/** Checks everything in an authorize request that must be right before we may redirect back. */
export async function checkAuthorizeParams(p: Record<string, string | undefined>) {
  const client = p.client_id ? await getClient(p.client_id) : null;
  if (!client) return { error: "This connection request is not from a registered client. Start again from Claude." } as const;
  if (!p.redirect_uri || !redirectMatches(client.uris, p.redirect_uri)) return { error: "The return address in this request doesn't match the one Claude registered." } as const;
  if (p.response_type !== "code") return { error: "Unsupported response_type.", redirect: true } as const;
  if (!p.code_challenge || p.code_challenge_method !== "S256") return { error: "This request is missing PKCE (S256).", redirect: true } as const;
  return { client } as const;
}

/* ---------- Codes and tokens ---------- */

export async function createCode(o: { clientId: string; redirectUri: string; challenge: string; resource?: string }) {
  const code = randomToken();
  await run(`INSERT INTO oauth_codes(code_hash, client_id, redirect_uri, challenge, resource, expires_at) VALUES(?,?,?,?,?,?)`, [
    await sha256(code), o.clientId, o.redirectUri, o.challenge, o.resource || null, new Date(Date.now() + CODE_TTL_MS).toISOString(),
  ]);
  await run(`DELETE FROM oauth_codes WHERE expires_at < ?`, [nowIso()]);
  return code;
}

async function issueTokens(clientId: string, grantId: string) {
  const access = randomToken();
  const refresh = randomToken();
  const now = nowIso();
  await run(`INSERT INTO oauth_tokens(token_hash, kind, client_id, grant_id, expires_at, created_at) VALUES(?,?,?,?,?,?)`, [await sha256(access), "access", clientId, grantId, new Date(Date.now() + ACCESS_TTL_S * 1000).toISOString(), now]);
  await run(`INSERT INTO oauth_tokens(token_hash, kind, client_id, grant_id, expires_at, created_at) VALUES(?,?,?,?,?,?)`, [await sha256(refresh), "refresh", clientId, grantId, new Date(Date.now() + REFRESH_TTL_MS).toISOString(), now]);
  await run(`DELETE FROM oauth_tokens WHERE expires_at < ?`, [now]);
  return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TTL_S, refresh_token: refresh, scope: SCOPE };
}

type TokenError = { error: string; error_description?: string };

export async function exchangeCode(f: URLSearchParams): Promise<TokenError | Awaited<ReturnType<typeof issueTokens>>> {
  const code = f.get("code") || "";
  const hash = await sha256(code);
  const row = await one<{ client_id: string; redirect_uri: string; challenge: string; expires_at: string }>(`SELECT * FROM oauth_codes WHERE code_hash = ?`, [hash]);
  if (!row) return { error: "invalid_grant", error_description: "Unknown or used code" };
  await run(`DELETE FROM oauth_codes WHERE code_hash = ?`, [hash]); // single use
  if (row.expires_at < nowIso()) return { error: "invalid_grant", error_description: "Code expired" };
  if (f.get("client_id") && f.get("client_id") !== row.client_id) return { error: "invalid_grant", error_description: "Client mismatch" };
  if (f.get("redirect_uri") && f.get("redirect_uri") !== row.redirect_uri) return { error: "invalid_grant", error_description: "redirect_uri mismatch" };
  const verifier = f.get("code_verifier") || "";
  if (!verifier || (await s256(verifier)) !== row.challenge) return { error: "invalid_grant", error_description: "PKCE check failed" };
  return issueTokens(row.client_id, uid());
}

export async function refreshTokens(f: URLSearchParams): Promise<TokenError | Awaited<ReturnType<typeof issueTokens>>> {
  const hash = await sha256(f.get("refresh_token") || "");
  const row = await one<{ client_id: string; grant_id: string; expires_at: string }>(`SELECT * FROM oauth_tokens WHERE token_hash = ? AND kind = 'refresh'`, [hash]);
  if (!row || row.expires_at < nowIso()) return { error: "invalid_grant", error_description: "Refresh token expired or revoked" };
  if (f.get("client_id") && f.get("client_id") !== row.client_id) return { error: "invalid_grant", error_description: "Client mismatch" };
  await run(`DELETE FROM oauth_tokens WHERE token_hash = ?`, [hash]); // rotate
  return issueTokens(row.client_id, row.grant_id);
}

/** Is this bearer token a live access token? */
export async function checkAccessToken(token: string) {
  if (!token) return false;
  const row = await one<{ expires_at: string }>(`SELECT expires_at FROM oauth_tokens WHERE token_hash = ? AND kind = 'access'`, [await sha256(token)]);
  return !!row && row.expires_at > nowIso();
}

/** For Settings: how many Claude connections are signed in. */
export async function connectorStatus() {
  const rows = await all<{ grant_id: string; client_id: string; created_at: string; name: string | null }>(
    `SELECT t.grant_id, t.client_id, MAX(t.created_at) created_at, c.name FROM oauth_tokens t LEFT JOIN oauth_clients c ON c.client_id = t.client_id
     WHERE t.kind = 'refresh' AND t.expires_at > ? GROUP BY t.grant_id ORDER BY created_at DESC`, [nowIso()]);
  return rows;
}

export async function disconnectAll() {
  await run(`DELETE FROM oauth_tokens`);
  await run(`DELETE FROM oauth_codes`);
}
