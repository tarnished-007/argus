import { getSetting } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await getSetting("bg_data");
  const m = data?.match(/^data:(image\/[a-z+]+);base64,(.+)$/);
  if (!m) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(m[2], "base64"), {
    headers: { "content-type": m[1], "cache-control": "public, max-age=31536000, immutable" },
  });
}
