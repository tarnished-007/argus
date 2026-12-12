import { NextResponse, type NextRequest } from "next/server";
import { roleFromCookie } from "@/lib/auth";
import { checkAuthorizeParams, createCode, originOf } from "@/lib/oauth";

export const dynamic = "force-dynamic";

const KEEP = ["response_type", "client_id", "redirect_uri", "code_challenge", "code_challenge_method", "state", "scope", "resource"];

/** The Allow / Cancel button on /oauth/authorize. Only the admin password (or an admin session) can approve. */
export async function POST(req: NextRequest) {
  const form = await req.formData();
  const p: Record<string, string> = {};
  for (const k of KEEP) { const v = form.get(k); if (typeof v === "string") p[k] = v; }
  const origin = originOf(req);
  const check = await checkAuthorizeParams(p);
  const back = (extra: Record<string, string>) => {
    const u = new URL("/oauth/authorize", origin);
    for (const [k, v] of Object.entries({ ...p, ...extra })) u.searchParams.set(k, v);
    return NextResponse.redirect(u, 303);
  };
  if ("error" in check) return back({});

  const done = (params: Record<string, string>) => {
    const u = new URL(p.redirect_uri);
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
    if (p.state) u.searchParams.set("state", p.state);
    u.searchParams.set("iss", origin);
    return NextResponse.redirect(u, 303);
  };
  if (form.get("decision") !== "allow") return done({ error: "access_denied" });

  const admin = process.env.APP_PASSWORD;
  const isAdmin = (await roleFromCookie(req.cookies.get("ar_auth")?.value)) === "admin";
  const pw = String(form.get("password") || "");
  if (!isAdmin && !(admin && pw === admin)) return back({ error: "1" });

  const code = await createCode({ clientId: p.client_id, redirectUri: p.redirect_uri, challenge: p.code_challenge, resource: p.resource });
  return done({ code });
}
