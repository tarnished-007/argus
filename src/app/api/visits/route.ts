import { NextResponse, type NextRequest } from "next/server";
import { roleFromCookie } from "@/lib/auth";
import { unseenCount } from "@/lib/visits";

export const dynamic = "force-dynamic";

/** Unseen client visits, for the red dot on the bell. Admin only. */
export async function GET(req: NextRequest) {
  const role = await roleFromCookie(req.cookies.get("ar_auth")?.value);
  if (role !== "admin") return NextResponse.json({ unseen: 0 });
  return NextResponse.json({ unseen: await unseenCount() }, { headers: { "cache-control": "no-store" } });
}
