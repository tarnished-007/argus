import { NextResponse, type NextRequest } from "next/server";
import { roleFromCookie } from "@/lib/auth";
import { deviceFrom, placeFrom, recordVisit } from "@/lib/visits";

export const dynamic = "force-dynamic";

/** Called by the page beacon on every page the client (view-only login) opens. Admin visits are ignored. */
export async function POST(req: NextRequest) {
  const role = await roleFromCookie(req.cookies.get("ar_auth")?.value);
  if (role !== "viewer") return new NextResponse(null, { status: 204 });
  const body = (await req.json().catch(() => ({}))) as { path?: unknown };
  const path = typeof body.path === "string" && body.path.startsWith("/") ? body.path : "/";
  await recordVisit(path, deviceFrom(req.headers.get("user-agent") || ""), placeFrom(req.headers));
  return new NextResponse(null, { status: 204 });
}
