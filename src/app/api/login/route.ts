import { NextResponse } from "next/server";
import { passwordHash } from "@/lib/auth";

export async function POST(req: Request) {
  const form = await req.formData();
  const pw = String(form.get("password") || "");
  const next = String(form.get("next") || "/");
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/";
  const admin = process.env.APP_PASSWORD;
  const viewer = process.env.VIEWER_PASSWORD;
  let token: string | null = null;
  if (admin && pw === admin) token = await passwordHash(pw);
  else if (viewer && pw === viewer) token = await passwordHash(`viewer:${pw}`);
  if (!token) return NextResponse.redirect(new URL(`/login?error=1&next=${encodeURIComponent(safeNext)}`, req.url), 303);
  const res = NextResponse.redirect(new URL(safeNext, req.url), 303);
  res.cookies.set("ar_auth", token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 60 });
  return res;
}
