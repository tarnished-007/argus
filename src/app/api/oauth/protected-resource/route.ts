import { NextResponse } from "next/server";
import { originOf, protectedResourceMetadata } from "@/lib/oauth";

export const dynamic = "force-dynamic";

/** Served at /.well-known/oauth-protected-resource[/api/mcp] (rewrite in next.config.ts). */
export async function GET(req: Request) {
  return NextResponse.json(protectedResourceMetadata(originOf(req)), { headers: { "access-control-allow-origin": "*" } });
}
