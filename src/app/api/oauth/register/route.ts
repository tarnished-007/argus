import { NextResponse } from "next/server";
import { registerClient } from "@/lib/oauth";

export const dynamic = "force-dynamic";

/** Dynamic client registration (RFC 7591). Claude calls this before the sign-in page. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "invalid_client_metadata" }, { status: 400 });
  const r = await registerClient(body);
  if ("error" in r) return NextResponse.json(r, { status: 400 });
  return NextResponse.json(r, { status: 201, headers: { "cache-control": "no-store" } });
}
