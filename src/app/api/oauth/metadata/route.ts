import { NextResponse } from "next/server";
import { authServerMetadata, originOf } from "@/lib/oauth";

export const dynamic = "force-dynamic";

/** Served at /.well-known/oauth-authorization-server (rewrite in next.config.ts). */
export async function GET(req: Request) {
  return NextResponse.json(authServerMetadata(originOf(req)), { headers: { "access-control-allow-origin": "*" } });
}
