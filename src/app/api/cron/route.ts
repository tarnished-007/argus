import { NextResponse } from "next/server";
import { all, getSetting } from "@/lib/db";
import { checkBrandRun, rescoreAll, syncBrand } from "@/lib/ingest";
import { syncStore } from "@/lib/shopify";
import type { Brand } from "@/lib/types";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** Daily job (vercel.json): finish yesterday's scrapes, start new ones, refresh stores, re-score. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const log: string[] = [];
  const brands = await all<Brand>(`SELECT * FROM brands`);
  if (new URL(req.url).searchParams.get("collect")) {
    for (const b of brands.filter((x) => x.pending_run)) log.push(`${b.name}: ${(await checkBrandRun(b.id).catch((e) => ({ message: String(e) }))).message}`);
    await rescoreAll();
    return NextResponse.json({ ok: true, log });
  }
  // Apify bills per ad scraped, so competitors refresh every N days (Settings), stores (free) daily.
  const every = Number((await getSetting("refresh_days")) ?? 7);
  const due = (b: Brand) => every > 0 && (!b.last_synced_at || Date.now() - new Date(b.last_synced_at).getTime() > (every - 0.5) * 86400000);
  for (const b of brands) {
    if (!due(b)) {
      if (b.pending_run) log.push(`${b.name}: ${(await checkBrandRun(b.id).catch((e) => ({ message: String(e) }))).message}`);
      continue;
    }
    try {
      if (b.pending_run) log.push(`${b.name}: ${(await checkBrandRun(b.id)).message}`);
      log.push(`${b.name}: ${(await syncBrand(b)).message}`);
    } catch (e) {
      log.push(`${b.name}: ${(e as Error).message}`);
    }
  }
  const stores = await all<{ domain: string }>(`SELECT domain FROM stores`);
  for (const s of stores) {
    try {
      const r = await syncStore(s.domain);
      log.push(`${s.domain}: ${r.count} products`);
    } catch (e) {
      log.push(`${s.domain}: ${(e as Error).message}`);
    }
  }
  await rescoreAll();
  return NextResponse.json({ ok: true, log });
}
