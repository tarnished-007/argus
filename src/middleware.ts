import { NextResponse, type NextRequest } from "next/server";
import { passwordHash } from "@/lib/auth";

export async function middleware(req: NextRequest) {
  const pw = process.env.APP_PASSWORD;
  if (!pw) return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (pathname === "/login" || pathname === "/api/login" || pathname === "/api/cron" || pathname === "/api/bg" || pathname.startsWith("/bg/")) return NextResponse.next();
  if (req.cookies.get("ar_auth")?.value === (await passwordHash(pw))) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|argus-mark.svg).*)"] };
