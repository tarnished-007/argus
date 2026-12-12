import { revalidatePath } from "next/cache";
import { all, nowIso, one, run } from "../db";
import { adStatus, daysRunning } from "../score";
import { brandProfile } from "../claude";
import { checkBrandRun, syncBrand, upsertAds } from "../ingest";
import { adLibraryUrl, apifyItems, apifyReady, apifyRun, apifyStart } from "../apify";
import { checkAllKeys, listKeys, toView, usableKeys } from "../apifyKeys";
import { EU_COUNTRIES, metaSearch, metaToken } from "../meta";
import type { Ad, Brand } from "../types";

/**
 * The tools Claude sees through the Argus connector. Reads are free. Saving to the swipe file and
 * breakdowns write to Argus. Refreshes and live searches spend Apify credit, so they only run with
 * confirmed: true, after the user said yes in the chat.
 */

type Json = Record<string, unknown>;
type Ctx = { origin: string };
export type ToolResult = { content: ({ type: "text"; text: string } | { type: "image"; data: string; mimeType: string })[]; structuredContent?: Json; isError?: boolean };
type Tool = {
  name: string;
  title: string;
  description: string;
  inputSchema: Json;
  annotations: Json;
  run: (args: Json, ctx: Ctx) => Promise<ToolResult>;
};

const COST_PER_AD = 0.75 / 1000;

const ok = (data: Json, extra: ToolResult["content"] = []): ToolResult => ({ content: [{ type: "text", text: JSON.stringify(data, null, 1) }, ...extra], structuredContent: data });
const fail = (message: string): ToolResult => ({ content: [{ type: "text", text: message }], isError: true });

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const num = (v: unknown, def: number, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def;
};
const clip = (s: string | null | undefined, n: number) => {
  const t = (s || "").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : null);
const libraryUrl = (id: string) => `https://www.facebook.com/ads/library/?id=${encodeURIComponent(id)}`;

type AdRow = Ad & { brand_name?: string | null; saved_at?: string | null };

function compactAd(a: AdRow, ctx: Ctx) {
  return {
    id: a.id,
    competitor: a.brand_name || null,
    page: a.page_name,
    status: adStatus(a),
    score: a.score,
    days_running: daysRunning(a),
    versions: a.versions,
    format: a.format,
    started: day(a.start_date),
    hook: clip((a.body || "").split(/\n/)[0], 160),
    headline: clip(a.title, 120) || null,
    cta: a.cta,
    landing_page: a.link_url,
    landing_type: a.landing_type,
    in_swipe_file: !!a.saved_at,
    argus_url: `${ctx.origin}/ads/${a.id}`,
  };
}

async function findBrand(q: string): Promise<Brand | null> {
  if (!q) return null;
  return (
    (await one<Brand>(`SELECT * FROM brands WHERE id = ?`, [q])) ||
    (await one<Brand>(`SELECT * FROM brands WHERE LOWER(name) = LOWER(?)`, [q])) ||
    (await one<Brand>(`SELECT * FROM brands WHERE LOWER(name) LIKE LOWER(?) ORDER BY LENGTH(name) LIMIT 1`, [`%${q}%`]))
  );
}

async function creditSummary() {
  await usableKeys(); // re-reads credit that is older than 30 minutes
  const keys = (await listKeys()).map(toView);
  const usable = keys.filter((k) => k.state === "ready" || k.state === "unchecked");
  return {
    accounts: keys.length,
    usable_accounts: usable.length,
    usd_left: Number(usable.reduce((s, k) => s + (k.left ?? 0), 0).toFixed(2)),
  };
}

const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const SPEND = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true };

const confirmedProp = {
  confirmed: {
    type: "boolean",
    description: "Leave out or false first: you get the cost estimate to show the user. Set true only after the user said yes in this chat.",
  },
};

export const TOOLS: Tool[] = [
  {
    name: "argus_overview",
    title: "Argus overview",
    description: "Start here. Summary of everything Argus tracks: competitors, ad counts, current winning ads, what changed in the last 7 days, and Apify credit left.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: READ,
    async run(_a, ctx) {
      const since = new Date(Date.now() - 7 * 86400000).toISOString();
      const [counts, winners, brands, newAds, stopped] = await Promise.all([
        one<{ total: number; active: number; winners: number }>(`SELECT COUNT(*) total, SUM(is_active) active, SUM(CASE WHEN is_active = 1 AND score >= 70 THEN 1 ELSE 0 END) winners FROM ads WHERE brand_id IS NOT NULL`),
        all<AdRow>(`SELECT ads.*, b.name brand_name, s.saved_at FROM ads JOIN brands b ON b.id = ads.brand_id LEFT JOIN saved s ON s.ad_id = ads.id WHERE ads.is_active = 1 ORDER BY ads.score DESC LIMIT 10`),
        all<{ name: string; ads: number; active: number; last_synced_at: string | null }>(`SELECT b.name, COUNT(a.id) ads, COALESCE(SUM(a.is_active), 0) active, b.last_synced_at FROM brands b LEFT JOIN ads a ON a.brand_id = b.id GROUP BY b.id ORDER BY active DESC`),
        one<{ n: number }>(`SELECT COUNT(*) n FROM ads WHERE brand_id IS NOT NULL AND start_date >= ?`, [since]),
        one<{ n: number }>(`SELECT COUNT(*) n FROM ads WHERE brand_id IS NOT NULL AND is_active = 0 AND end_date >= ?`, [since]),
      ]);
      return ok({
        competitors: brands.map((b) => ({ name: b.name, ads: b.ads, active_ads: b.active, last_refreshed: day(b.last_synced_at) })),
        ads_tracked: counts?.total ?? 0,
        active_ads: counts?.active ?? 0,
        winning_ads: counts?.winners ?? 0,
        last_7_days: { new_ads: newAds?.n ?? 0, ads_stopped: stopped?.n ?? 0 },
        top_winners: winners.map((a) => compactAd(a, ctx)),
        apify_credit: await creditSummary(),
        argus_url: ctx.origin,
      });
    },
  },
  {
    name: "find_ads",
    title: "Find ads",
    description: "Search the ads Argus has collected. Ads are ranked by a winning score (0-100) from days running, number of versions, still active and reach. Status: Winner (60+ days, or 30+ with 2+ versions), Scaling (under 21 days with 5+ versions), Testing (under 14 days), Steady, Ended.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Words to find in the ad copy, headline or page name" },
        competitor: { type: "string", description: "Competitor name (or part of it) or id" },
        status: { type: "string", enum: ["active", "winners", "ended", "all"], description: "Default active" },
        format: { type: "string", enum: ["video", "image", "carousel", "text"] },
        landing_type: { type: "string", description: "e.g. product, advertorial, listicle, quiz, blog" },
        min_days_running: { type: "number" },
        started_within_days: { type: "number", description: "Only ads that started in the last N days" },
        scope: { type: "string", enum: ["competitors", "everything"], description: "competitors (default) = only tracked competitors; everything = also ads found by live searches" },
        sort: { type: "string", enum: ["score", "longest", "versions", "newest"], description: "Default score" },
        limit: { type: "number", description: "1 to 50, default 20" },
        offset: { type: "number" },
      },
      additionalProperties: false,
    },
    annotations: READ,
    async run(a, ctx) {
      const where: string[] = [];
      const args: (string | number)[] = [];
      if (str(a.scope) !== "everything") where.push("ads.brand_id IS NOT NULL");
      if (str(a.competitor)) {
        const b = await findBrand(str(a.competitor));
        if (!b) return fail(`No competitor matches "${str(a.competitor)}". Use list_competitors to see the names.`);
        where.push("ads.brand_id = ?"); args.push(b.id);
      }
      const status = str(a.status) || "active";
      if (status === "active") where.push("ads.is_active = 1");
      if (status === "winners") where.push("ads.is_active = 1 AND ads.score >= 70");
      if (status === "ended") where.push("ads.is_active = 0");
      if (str(a.format)) { where.push("ads.format = ?"); args.push(str(a.format)); }
      if (str(a.landing_type)) { where.push("ads.landing_type = ?"); args.push(str(a.landing_type)); }
      if (a.min_days_running) { where.push("ads.start_date <= ?"); args.push(new Date(Date.now() - num(a.min_days_running, 0, 0, 3650) * 86400000).toISOString()); }
      if (a.started_within_days) { where.push("ads.start_date >= ?"); args.push(new Date(Date.now() - num(a.started_within_days, 30, 0, 3650) * 86400000).toISOString()); }
      if (str(a.query)) { const q = `%${str(a.query)}%`; where.push("(ads.body LIKE ? OR ads.title LIKE ? OR ads.page_name LIKE ?)"); args.push(q, q, q); }
      const order = { score: "ads.score DESC", longest: "ads.start_date ASC", versions: "ads.versions DESC", newest: "ads.start_date DESC" }[str(a.sort) || "score"] || "ads.score DESC";
      const limit = num(a.limit, 20, 1, 50);
      const offset = num(a.offset, 0, 0, 100000);
      const w = where.length ? `WHERE ${where.join(" AND ")}` : "";
      const [rows, total] = await Promise.all([
        all<AdRow>(`SELECT ads.*, b.name brand_name, s.saved_at FROM ads LEFT JOIN brands b ON b.id = ads.brand_id LEFT JOIN saved s ON s.ad_id = ads.id ${w} ORDER BY ${order} LIMIT ? OFFSET ?`, [...args, limit, offset]),
        one<{ n: number }>(`SELECT COUNT(*) n FROM ads ${w}`, args),
      ]);
      return ok({ total: total?.n ?? 0, offset, returned: rows.length, ads: rows.map((r) => compactAd(r, ctx)) });
    },
  },
  {
    name: "get_ad",
    title: "Get one ad",
    description: "Everything about one ad: full copy, headline, CTA, landing page, video or image link, platforms, dates, score, swipe-file notes and any saved breakdown. Also returns the thumbnail (the video's first frame) as an image so you can see it.",
    inputSchema: {
      type: "object",
      properties: { ad_id: { type: "string" }, include_thumbnail: { type: "boolean", description: "Default true" } },
      required: ["ad_id"],
      additionalProperties: false,
    },
    annotations: READ,
    async run(a, ctx) {
      const ad = await one<AdRow & { board: string | null; notes: string | null; analysis: string | null; analyzed_at: string | null }>(
        `SELECT ads.*, b.name brand_name, s.saved_at, s.board, s.notes, s.analysis, s.analyzed_at FROM ads LEFT JOIN brands b ON b.id = ads.brand_id LEFT JOIN saved s ON s.ad_id = ads.id WHERE ads.id = ?`, [str(a.ad_id)]);
      if (!ad) return fail(`No ad with id ${str(a.ad_id)} in Argus.`);
      const data = {
        ...compactAd(ad, ctx),
        copy: ad.body,
        headline: ad.title,
        ended: day(ad.end_date),
        active: !!ad.is_active,
        platforms: ad.platforms,
        countries: ad.countries,
        eu_reach: ad.eu_reach,
        media_url: ad.media_url,
        thumbnail_url: ad.thumb_url,
        first_seen_by_argus: day(ad.first_seen),
        last_seen_by_argus: day(ad.last_seen),
        ad_library_url: libraryUrl(ad.id),
        swipe_file: ad.saved_at ? { board: ad.board, notes: ad.notes, saved: day(ad.saved_at) } : null,
        breakdown: ad.analysis || null,
        note: ad.format === "video" ? "media_url is the video file (Facebook CDN links expire after a while). You can't play video here; the thumbnail below is its first frame." : undefined,
      };
      const extra: ToolResult["content"] = [];
      if (a.include_thumbnail !== false && ad.thumb_url) {
        try {
          const res = await fetch(ad.thumb_url, { cache: "no-store", signal: AbortSignal.timeout(6000) });
          const type = res.headers.get("content-type") || "";
          const buf = Buffer.from(await res.arrayBuffer());
          if (res.ok && type.startsWith("image/") && buf.length < 1_500_000) extra.push({ type: "image", data: buf.toString("base64"), mimeType: type.split(";")[0] });
        } catch { /* thumbnail links expire; the text is still useful */ }
      }
      return ok(data, extra);
    },
  },
  {
    name: "list_competitors",
    title: "List competitors",
    description: "The competitors Argus tracks, with Facebook page ids, countries, store domain, ad counts and when they were last refreshed.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: READ,
    async run() {
      const rows = await all<Brand & { ads: number; active: number; winners: number }>(
        `SELECT b.*, COUNT(a.id) ads, COALESCE(SUM(a.is_active), 0) active, COALESCE(SUM(CASE WHEN a.is_active = 1 AND a.score >= 70 THEN 1 ELSE 0 END), 0) winners
         FROM brands b LEFT JOIN ads a ON a.brand_id = b.id GROUP BY b.id ORDER BY b.name`);
      return ok({
        competitors: rows.map((b) => ({
          id: b.id, name: b.name, category: b.category || null, our_brand: !!b.is_own,
          facebook_page_ids: b.page_ids || null, search_terms: b.search_terms || null, countries: b.countries, store: b.domain || null,
          ads: b.ads, active_ads: b.active, winning_ads: b.winners, last_refreshed: b.last_synced_at, refresh_running: !!b.pending_run,
        })),
      });
    },
  },
  {
    name: "competitor_activity",
    title: "Competitor activity",
    description: "What competitors did recently: new ads, ads they stopped (with how long they ran), product launches and price changes from their Shopify stores.",
    inputSchema: {
      type: "object",
      properties: {
        days: { type: "number", description: "Look back this many days, default 7, max 90" },
        competitor: { type: "string" },
        type: { type: "string", enum: ["new_ads", "stopped_ads", "launches", "price_changes", "all"], description: "Default all" },
      },
      additionalProperties: false,
    },
    annotations: READ,
    async run(a, ctx) {
      const days = num(a.days, 7, 1, 90);
      const since = new Date(Date.now() - days * 86400000).toISOString();
      const type = str(a.type) || "all";
      const b = str(a.competitor) ? await findBrand(str(a.competitor)) : null;
      if (str(a.competitor) && !b) return fail(`No competitor matches "${str(a.competitor)}".`);
      const bf = b ? " AND a.brand_id = ?" : "";
      const sf = b ? " AND p.domain = ?" : "";
      const ba = b ? [b.id] : [];
      const sa = b ? [b.domain || "-"] : [];
      const out: Json = { days, competitor: b?.name || "all" };
      if (type === "all" || type === "new_ads") {
        const rows = await all<AdRow>(`SELECT a.*, b.name brand_name FROM ads a JOIN brands b ON b.id = a.brand_id WHERE a.start_date >= ?${bf} ORDER BY a.start_date DESC LIMIT 60`, [since, ...ba]);
        out.new_ads = rows.map((r) => compactAd(r, ctx));
      }
      if (type === "all" || type === "stopped_ads") {
        const rows = await all<AdRow>(`SELECT a.*, b.name brand_name FROM ads a JOIN brands b ON b.id = a.brand_id WHERE a.is_active = 0 AND a.end_date >= ?${bf} ORDER BY a.end_date DESC LIMIT 60`, [since, ...ba]);
        out.stopped_ads = rows.map((r) => ({ ...compactAd(r, ctx), stopped: day(r.end_date) }));
      }
      if (type === "all" || type === "launches") {
        out.launches = await all(`SELECT p.title, p.domain store, p.price_min price, substr(p.created_at, 1, 10) launched, 'https://' || p.domain || '/products/' || p.handle url FROM store_products p WHERE p.created_at >= ?${sf} ORDER BY p.created_at DESC LIMIT 60`, [since, ...sa]);
      }
      if (type === "all" || type === "price_changes") {
        const rows = await all<{ title: string; store: string; price: number; compare_at: number | null; seen: string; prev: number | null; url: string }>(
          `SELECT p.title, p.domain store, h.price, h.compare_at, substr(h.seen_at, 1, 10) seen, 'https://' || p.domain || '/products/' || p.handle url,
             (SELECT h2.price FROM price_history h2 WHERE h2.product_key = h.product_key AND h2.seen_at < h.seen_at ORDER BY h2.seen_at DESC LIMIT 1) prev
           FROM price_history h JOIN store_products p ON p.id = h.product_key WHERE h.seen_at >= ?${sf} ORDER BY h.seen_at DESC LIMIT 120`, [since, ...sa]);
        out.price_changes = rows.filter((r) => r.prev !== null && r.prev !== r.price).slice(0, 60).map((r) => ({ title: r.title, store: r.store, from: r.prev, to: r.price, compare_at: r.compare_at, date: r.seen, url: r.url }));
      }
      return ok(out);
    },
  },
  {
    name: "store_products",
    title: "Store products",
    description: "Products from competitors' Shopify stores (Store Spy): prices, discounts, launch dates. Free data, refreshed daily.",
    inputSchema: {
      type: "object",
      properties: {
        store: { type: "string", description: "Store domain or competitor name. Leave out for all stores." },
        filter: { type: "string", enum: ["all", "discounted", "new"], description: "new = launched in the last 30 days" },
        query: { type: "string", description: "Words in the product title or type" },
        limit: { type: "number", description: "1 to 100, default 40" },
      },
      additionalProperties: false,
    },
    annotations: READ,
    async run(a) {
      const where: string[] = [];
      const args: (string | number)[] = [];
      if (str(a.store)) {
        const b = await findBrand(str(a.store));
        const domain = b?.domain || str(a.store).replace(/^https?:\/\//, "").replace(/\/.*$/, "").toLowerCase();
        where.push("p.domain = ?"); args.push(domain);
      }
      if (str(a.filter) === "discounted") where.push("p.compare_at IS NOT NULL AND p.compare_at > p.price_min");
      if (str(a.filter) === "new") { where.push("p.created_at >= ?"); args.push(new Date(Date.now() - 30 * 86400000).toISOString()); }
      if (str(a.query)) { where.push("(p.title LIKE ? OR p.product_type LIKE ?)"); args.push(`%${str(a.query)}%`, `%${str(a.query)}%`); }
      const rows = await all(
        `SELECT p.title, p.domain store, p.product_type type, p.price_min, p.price_max, p.compare_at, p.available, p.variants, substr(p.created_at, 1, 10) launched, 'https://' || p.domain || '/products/' || p.handle url
         FROM store_products p ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY p.created_at DESC LIMIT ?`, [...args, num(a.limit, 40, 1, 100)]);
      const stores = await all(`SELECT domain, name, currency, substr(last_synced_at, 1, 10) last_synced, error FROM stores ORDER BY name`);
      return ok({ stores, products: rows });
    },
  },
  {
    name: "swipe_file",
    title: "Swipe file",
    description: "Ads saved to the swipe file, with their board, notes and any breakdown.",
    inputSchema: { type: "object", properties: { board: { type: "string" }, limit: { type: "number", description: "1 to 100, default 40" } }, additionalProperties: false },
    annotations: READ,
    async run(a, ctx) {
      const rows = await all<AdRow & { board: string; notes: string; analysis: string | null }>(
        `SELECT ads.*, b.name brand_name, s.saved_at, s.board, s.notes, s.analysis FROM saved s JOIN ads ON ads.id = s.ad_id LEFT JOIN brands b ON b.id = ads.brand_id
         ${str(a.board) ? "WHERE s.board = ?" : ""} ORDER BY s.saved_at DESC LIMIT ?`, [...(str(a.board) ? [str(a.board)] : []), num(a.limit, 40, 1, 100)]);
      const boards = await all(`SELECT board, COUNT(*) ads FROM saved GROUP BY board ORDER BY board`);
      return ok({ boards, ads: rows.map((r) => ({ ...compactAd(r, ctx), board: r.board, notes: r.notes || null, breakdown: r.analysis ? clip(r.analysis, 600) : null })) });
    },
  },
  {
    name: "brand_profile",
    title: "Our brand profile",
    description: "The brand profile saved in Argus Settings (our product, audience, voice and rules). Read it before adapting competitor ads or writing hooks and briefs.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: READ,
    async run() {
      return ok({ brand_profile: await brandProfile() });
    },
  },
  {
    name: "apify_credit",
    title: "Apify credit",
    description: "Credit left on each connected Apify account (Apify scrapes the Ad Library for refreshes and live searches, about $0.75 per 1,000 ads).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: READ,
    async run() {
      const keys = (await checkAllKeys()).map(toView);
      return ok({
        ...(await creditSummary()),
        accounts_detail: keys.map((k) => ({ name: k.label, state: k.state, usd_left: k.left, usd_per_month: k.max_usd, resets: day(k.cycle_end), out_of_credit_until: k.state === "empty" ? day(k.empty_until) : null })),
      });
    },
  },
  {
    name: "save_to_swipe_file",
    title: "Save to swipe file",
    description: "Save an ad to the Argus swipe file, optionally on a board with notes. Saving again updates the board and notes.",
    inputSchema: {
      type: "object",
      properties: { ad_id: { type: "string" }, board: { type: "string", description: "Default Inspiration" }, notes: { type: "string" } },
      required: ["ad_id"],
      additionalProperties: false,
    },
    annotations: WRITE,
    async run(a) {
      const id = str(a.ad_id);
      if (!(await one(`SELECT id FROM ads WHERE id = ?`, [id]))) return fail(`No ad with id ${id}.`);
      const board = str(a.board).slice(0, 60) || "Inspiration";
      const notes = typeof a.notes === "string" ? a.notes.slice(0, 5000) : null;
      await run(
        `INSERT INTO saved(ad_id, saved_at, board, notes) VALUES(?,?,?,COALESCE(?, '')) ON CONFLICT(ad_id) DO UPDATE SET board = excluded.board, notes = CASE WHEN ? IS NULL THEN saved.notes ELSE excluded.notes END`,
        [id, nowIso(), board, notes, notes],
      );
      revalidatePath("/swipe");
      return ok({ saved: true, ad_id: id, board });
    },
  },
  {
    name: "save_ad_breakdown",
    title: "Save ad breakdown",
    description: "Save your breakdown of an ad (hook, angle, structure, why it works, how we could use it) onto the ad in Argus, where Sohaib and the client can read it. Replaces any earlier breakdown. Plain text or markdown, no em dashes.",
    inputSchema: {
      type: "object",
      properties: { ad_id: { type: "string" }, breakdown: { type: "string" } },
      required: ["ad_id", "breakdown"],
      additionalProperties: false,
    },
    annotations: WRITE,
    async run(a) {
      const id = str(a.ad_id);
      const text = str(a.breakdown).slice(0, 20000);
      if (!text) return fail("The breakdown is empty.");
      if (!(await one(`SELECT id FROM ads WHERE id = ?`, [id]))) return fail(`No ad with id ${id}.`);
      await run(
        `INSERT INTO saved(ad_id, saved_at, analysis, analyzed_at) VALUES(?,?,?,?) ON CONFLICT(ad_id) DO UPDATE SET analysis = excluded.analysis, analyzed_at = excluded.analyzed_at`,
        [id, nowIso(), text, nowIso()],
      );
      revalidatePath(`/ads/${id}`);
      revalidatePath("/swipe");
      return ok({ saved: true, ad_id: id, note: "Saving a breakdown also puts the ad in the swipe file." });
    },
  },
  {
    name: "refresh_competitor",
    title: "Refresh a competitor (uses Apify credit)",
    description: "Re-scrape all of a competitor's live ads from the Meta Ad Library. COSTS APIFY CREDIT. First call without confirmed to get the cost, tell the user, and call again with confirmed: true only after they say yes. Scraping takes 1 to 3 minutes; then call check_refresh.",
    inputSchema: { type: "object", properties: { competitor: { type: "string" }, ...confirmedProp }, required: ["competitor"], additionalProperties: false },
    annotations: SPEND,
    async run(a) {
      const b = await findBrand(str(a.competitor));
      if (!b) return fail(`No competitor matches "${str(a.competitor)}".`);
      const pages = Math.max(1, b.page_ids.split(",").filter((x) => x.trim()).length);
      const countries = Math.max(1, b.countries.split(",").filter((c) => c.trim() && c.trim().toUpperCase() !== "EU").length);
      const maxAds = pages * countries * 150;
      if (a.confirmed !== true) {
        return ok({
          needs_confirmation: true,
          competitor: b.name,
          up_to_ads: maxAds,
          max_cost_usd: Number((maxAds * COST_PER_AD).toFixed(2)),
          apify_credit: await creditSummary(),
          last_refreshed: b.last_synced_at,
          next_step: "Tell the user the cost and ask. If they say yes, call refresh_competitor again with confirmed: true.",
        });
      }
      if (!(await apifyReady()) && !(await metaToken())) return fail("No Apify account connected. Add one in Argus Settings.");
      const r = await syncBrand(b);
      revalidatePath("/brands");
      if (r.status === "error") return fail(r.message);
      return ok({ competitor: b.name, status: r.status, message: r.message, next_step: r.status === "pending" ? "Wait about 2 minutes, then call check_refresh." : undefined });
    },
  },
  {
    name: "check_refresh",
    title: "Check a refresh",
    description: "Check a competitor refresh started with refresh_competitor. When it is done the new ads are saved in Argus.",
    inputSchema: { type: "object", properties: { competitor: { type: "string" } }, required: ["competitor"], additionalProperties: false },
    annotations: { ...WRITE, idempotentHint: true },
    async run(a) {
      const b = await findBrand(str(a.competitor));
      if (!b) return fail(`No competitor matches "${str(a.competitor)}".`);
      const r = await checkBrandRun(b.id);
      if (r.status === "done") revalidatePath("/", "layout");
      if (r.status === "error") return fail(r.message);
      return ok({ competitor: b.name, status: r.status, message: r.message, ads_found: r.added ?? null });
    },
  },
  {
    name: "live_search",
    title: "Live Ad Library search (uses Apify credit)",
    description: "Search the whole Meta Ad Library by keyword, not just tracked competitors (up to 120 ads). US searches COST APIFY CREDIT: first call without confirmed to get the cost, tell the user, and call again with confirmed: true only after they say yes. Then call get_search_results with the run_ref after about 1 to 2 minutes.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string" }, country: { type: "string", description: "Two-letter code, default US. GB and EU use the free Meta API when it is connected." }, ...confirmedProp },
      required: ["query"],
      additionalProperties: false,
    },
    annotations: SPEND,
    async run(a, ctx) {
      const query = str(a.query);
      if (!query) return fail("Give a search query.");
      const c = (str(a.country) || "US").toUpperCase();
      if (c !== "US" && (await metaToken())) {
        const ads = await metaSearch({ searchTerms: query, countries: c === "EU" ? EU_COUNTRIES : [c], max: 200 });
        await upsertAds(ads, null);
        const rows = await all<AdRow>(`SELECT ads.*, NULL brand_name FROM ads WHERE id IN (${ads.slice(0, 50).map(() => "?").join(",") || "''"}) ORDER BY score DESC`, ads.slice(0, 50).map((x) => x.id!));
        return ok({ source: "Meta API (free)", found: ads.length, ads: rows.map((r) => compactAd(r, ctx)) });
      }
      if (a.confirmed !== true) {
        return ok({
          needs_confirmation: true, query, country: c, up_to_ads: 120, max_cost_usd: Number((120 * COST_PER_AD).toFixed(2)), apify_credit: await creditSummary(),
          next_step: "Tell the user the cost and ask. If they say yes, call live_search again with confirmed: true.",
        });
      }
      if (!(await apifyReady())) return fail("No Apify account connected. Add one in Argus Settings.");
      const runRef = await apifyStart([adLibraryUrl({ query, country: c === "EU" ? "ALL" : c })], 120);
      return ok({ status: "pending", run_ref: runRef, next_step: "Wait about 1 to 2 minutes, then call get_search_results with this run_ref." });
    },
  },
  {
    name: "get_search_results",
    title: "Get live search results",
    description: "Results of a live_search. Returns status pending while Apify is still scraping.",
    inputSchema: { type: "object", properties: { run_ref: { type: "string" }, limit: { type: "number", description: "1 to 50, default 30" } }, required: ["run_ref"], additionalProperties: false },
    annotations: { ...WRITE, idempotentHint: true },
    async run(a, ctx) {
      const r = await apifyRun(str(a.run_ref));
      if (["READY", "RUNNING"].includes(r.status)) return ok({ status: "pending", message: "Still scraping, try again in a minute." });
      const ads = await apifyItems(r.datasetId, r.keyId);
      await upsertAds(ads, null);
      const ids = ads.map((x) => x.id!).slice(0, 500);
      const rows = ids.length ? await all<AdRow>(`SELECT ads.*, b.name brand_name, s.saved_at FROM ads LEFT JOIN brands b ON b.id = ads.brand_id LEFT JOIN saved s ON s.ad_id = ads.id WHERE ads.id IN (${ids.map(() => "?").join(",")}) ORDER BY ads.score DESC LIMIT ?`, [...ids, num(a.limit, 30, 1, 50)]) : [];
      return ok({ status: r.status === "SUCCEEDED" ? "done" : `stopped (${r.status.toLowerCase()})`, found: ads.length, ads: rows.map((x) => compactAd(x, ctx)) });
    },
  },
];

export const INSTRUCTIONS = `Argus is Sohaib's competitor ad research tool for OH MY BLOCK (the Bar Maker, a kit for homemade no-bake snack bars). It tracks competitors' Meta ads (via the Ad Library) and their Shopify stores.
Start with argus_overview. Use find_ads and get_ad to study ads, competitor_activity for what changed, store_products for prices and launches, brand_profile before adapting anything for our brand.
You may save to the swipe file and save breakdowns without asking. refresh_competitor and live_search spend Apify credit: always show the cost and get a clear yes from the user before calling them with confirmed: true.
When you write for Sohaib: no em dashes, short and casual. Link ads with their argus_url.`;
