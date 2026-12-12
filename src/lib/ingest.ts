import { all, batch, nowIso, one, run } from "./db";
import { winningScore } from "./score";
import type { Ad, Brand } from "./types";
import { EU_COUNTRIES, metaSearch, metaToken } from "./meta";
import { adLibraryUrl, apifyItems, apifyReady, apifyRun, apifyStart } from "./apify";

/** Insert or update ads. Keeps first_seen so we know when an ad first appeared. */
export async function upsertAds(ads: Partial<Ad>[], brandId: string | null) {
  const now = nowIso();
  const stmts = ads.map((a) => {
    const score = winningScore({
      start_date: a.start_date ?? null,
      end_date: a.end_date ?? null,
      is_active: a.is_active ?? 1,
      versions: a.versions ?? 1,
      eu_reach: a.eu_reach ?? null,
    });
    return {
      sql: `INSERT INTO ads (id, brand_id, page_id, page_name, source, countries, start_date, end_date, is_active, versions, eu_reach, platforms, body, title, link_url, cta, format, media_url, thumb_url, landing_type, score, first_seen, last_seen)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET
              brand_id = COALESCE(excluded.brand_id, ads.brand_id),
              end_date = excluded.end_date,
              is_active = excluded.is_active,
              versions = MAX(excluded.versions, COALESCE(ads.versions,1)),
              eu_reach = COALESCE(excluded.eu_reach, ads.eu_reach),
              body = COALESCE(excluded.body, ads.body),
              title = COALESCE(excluded.title, ads.title),
              link_url = COALESCE(excluded.link_url, ads.link_url),
              cta = COALESCE(excluded.cta, ads.cta),
              format = CASE WHEN excluded.format = 'text' AND ads.format IS NOT NULL THEN ads.format ELSE excluded.format END,
              media_url = COALESCE(excluded.media_url, ads.media_url),
              thumb_url = COALESCE(excluded.thumb_url, ads.thumb_url),
              landing_type = COALESCE(excluded.landing_type, ads.landing_type),
              score = MAX(excluded.score, 0),
              last_seen = excluded.last_seen`,
      args: [
        a.id!, brandId, a.page_id ?? null, a.page_name ?? null, a.source ?? "apify", a.countries ?? null,
        a.start_date ?? null, a.end_date ?? null, a.is_active ?? 1, a.versions ?? 1, a.eu_reach ?? null,
        a.platforms ?? null, a.body ?? null, a.title ?? null, a.link_url ?? null, a.cta ?? null, a.format ?? null,
        a.media_url ?? null, a.thumb_url ?? null, a.landing_type ?? null, score, now, now,
      ],
    };
  });
  await batch(stmts);
  return ads.length;
}

/** Ads that stopped showing up in a fresh scrape of an active-only list have ended. */
async function markMissingEnded(brandId: string, seenIds: string[]) {
  if (!seenIds.length) return;
  const rows = await all<{ id: string }>(`SELECT id FROM ads WHERE brand_id = ? AND is_active = 1 AND source = 'apify'`, [brandId]);
  const seen = new Set(seenIds);
  const now = nowIso();
  await batch(rows.filter((r) => !seen.has(r.id)).map((r) => ({ sql: `UPDATE ads SET is_active = 0, end_date = COALESCE(end_date, ?) WHERE id = ?`, args: [now, r.id] })));
}

export type SyncResult = { status: "done" | "pending" | "error"; message: string; added?: number };

/**
 * Refresh one brand. Uses Apify (all countries, with video) when connected,
 * and the official Meta API for EU/UK reach numbers when a token exists.
 */
export async function syncBrand(brand: Brand): Promise<SyncResult> {
  const pageIds = brand.page_ids.split(",").map((s) => s.trim()).filter(Boolean);
  const countries = brand.countries.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
  const messages: string[] = [];
  let added = 0;

  if (await metaToken()) {
    const metaCountries = countries.flatMap((c) => (c === "EU" ? EU_COUNTRIES : c === "US" ? [] : [c]));
    if (metaCountries.length) {
      try {
        const ads = await metaSearch({ pageIds, searchTerms: pageIds.length ? undefined : brand.search_terms || brand.name, countries: metaCountries });
        added += await upsertAds(ads, brand.id);
        messages.push(`Meta API: ${ads.length} EU/UK ads`);
      } catch (e) {
        messages.push((e as Error).message);
      }
    }
  }

  if (await apifyReady()) {
    const scrapeCountries = countries.filter((c) => c !== "EU");
    const urls = (scrapeCountries.length ? scrapeCountries : ["US"]).flatMap((country) =>
      pageIds.length ? pageIds.map((pageId) => adLibraryUrl({ pageId, country })) : [adLibraryUrl({ query: brand.search_terms || brand.name, country })],
    );
    try {
      const runId = await apifyStart(urls, 150);
      await run(`UPDATE brands SET pending_run = ? WHERE id = ?`, [runId, brand.id]);
      messages.push("Scraping all live ads (takes 1 to 3 minutes)");
      await run(`UPDATE brands SET last_synced_at = ? WHERE id = ?`, [nowIso(), brand.id]);
      return { status: "pending", message: messages.join(" · "), added };
    } catch (e) {
      messages.push((e as Error).message);
    }
  }

  if (!messages.length) return { status: "error", message: "No data source connected yet. Add your Meta or Apify keys (Settings)." };
  await run(`UPDATE brands SET last_synced_at = ? WHERE id = ?`, [nowIso(), brand.id]);
  return { status: added ? "done" : "error", message: messages.join(" · "), added };
}

/** Check a running scrape; ingest it when finished. */
export async function checkBrandRun(brandId: string): Promise<SyncResult> {
  const brand = await one<Brand>(`SELECT * FROM brands WHERE id = ?`, [brandId]);
  if (!brand?.pending_run) return { status: "done", message: "Up to date" };
  const r = await apifyRun(brand.pending_run);
  if (["READY", "RUNNING"].includes(r.status)) return { status: "pending", message: "Still scraping…" };
  await run(`UPDATE brands SET pending_run = NULL WHERE id = ?`, [brandId]);
  if (r.status !== "SUCCEEDED") {
    // A run can stop half way (for example when the account runs out of credit). Keep what it found.
    const partial = await apifyItems(r.datasetId, r.keyId).catch(() => []);
    if (!partial.length) return { status: "error", message: `Scrape ${r.status.toLowerCase()}` };
    await upsertAds(partial, brandId);
    return { status: "done", message: `Scrape stopped early (${r.status.toLowerCase()}), kept ${partial.length} ads`, added: partial.length };
  }
  const ads = await apifyItems(r.datasetId, r.keyId);
  await upsertAds(ads, brandId);
  await markMissingEnded(brandId, ads.map((a) => a.id!));
  return { status: "done", message: `Found ${ads.length} live ads`, added: ads.length };
}

/** Re-score everything (days running changes every day). */
export async function rescoreAll() {
  const ads = await all<Ad>(`SELECT id, start_date, end_date, is_active, versions, eu_reach FROM ads`);
  await batch(ads.map((a) => ({ sql: `UPDATE ads SET score = ? WHERE id = ?`, args: [winningScore(a), a.id] })));
}
