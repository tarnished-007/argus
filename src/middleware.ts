import { NextResponse, type NextRequest } from "next/server";
import { roleFromCookie } from "@/lib/auth";

export async function middleware(req: NextRequest) {
  const pw = process.env.APP_PASSWORD;
  if (!pw) return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (pathname === "/login" || pathname === "/api/login" || pathname === "/api/cron" || pathname === "/api/bg" || pathname.startsWith("/bg/")) return NextResponse.next();
  // Claude connector: the MCP endpoint checks its own bearer token; sign-in pages check the admin password themselves.
  if (pathname === "/api/mcp" || pathname.startsWith("/.well-known/") || pathname.startsWith("/api/oauth/") || pathname === "/oauth/authorize") return NextResponse.next();
  const role = await roleFromCookie(req.cookies.get("ar_auth")?.value);
  if (role === "admin") return NextResponse.next();
  if (role === "viewer") {
    if (pathname.startsWith("/settings") || pathname.startsWith("/visits")) return NextResponse.redirect(new URL("/", req.url));
    return NextResponse.next();
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|argus-mark.svg).*)"] };
