import { NextResponse } from "next/server";
import { exchangeCode, refreshTokens } from "@/lib/oauth";

export const dynamic = "force-dynamic";

const headers = { "cache-control": "no-store", pragma: "no-cache" };

/** Token endpoint: code exchange and refresh (form-urlencoded, public client, PKCE). */
export async function POST(req: Request) {
  const type = req.headers.get("content-type") || "";
  const raw = await req.text();
  let f: URLSearchParams;
  if (type.includes("application/json")) {
    let j: Record<string, string> = {};
    try { j = JSON.parse(raw || "{}"); } catch { return NextResponse.json({ error: "invalid_request" }, { status: 400, headers }); }
    f = new URLSearchParams(Object.entries(j).map(([k, v]) => [k, String(v)]));
  } else f = new URLSearchParams(raw);
  const grant = f.get("grant_type");
  const r = grant === "authorization_code" ? await exchangeCode(f) : grant === "refresh_token" ? await refreshTokens(f) : { error: "unsupported_grant_type" };
  if ("error" in r) return NextResponse.json(r, { status: 400, headers });
  return NextResponse.json(r, { headers });
}
