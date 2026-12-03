import { getSetting, setSetting } from "./db";
import { classifyLanding } from "./landing";
import type { Ad } from "./types";

const GRAPH = () => `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v25.0"}`;

export async function metaToken(): Promise<string | null> {
  return (await getSetting("meta_long_token")) || process.env.META_ACCESS_TOKEN || null;
}

export const EU_COUNTRIES = ["AT","BE","BG","HR","CY","CZ","DK","EE","FI","FR","DE","GR","HU","IE","IT","LV","LT","LU","MT","NL","PL","PT","RO","SK","SI","ES","SE"];

const FIELDS = [
  "id",
  "ad_creation_time",
  "ad_creative_bodies",
  "ad_creative_link_titles",
  "ad_creative_link_captions",
  "ad_creative_link_descriptions",
  "ad_delivery_start_time",
  "ad_delivery_stop_time",
  "page_id",
  "page_name",
  "publisher_platforms",
  "eu_total_reach",
  "languages",
].join(",");

type MetaAd = {
  id: string;
  ad_creative_bodies?: string[];
  ad_creative_link_titles?: string[];
  ad_creative_link_captions?: string[];
  ad_delivery_start_time?: string;
  ad_delivery_stop_time?: string;
  page_id?: string;
  page_name?: string;
  publisher_platforms?: string[];
  eu_total_reach?: number;
};

export type MetaQuery = {
  searchTerms?: string;
  pageIds?: string[];
  countries: string[]; // e.g. ["GB"] or EU list
  activeStatus?: "ALL" | "ACTIVE" | "INACTIVE";
  max?: number;
};

export async function metaSearch(q: MetaQuery): Promise<Partial<Ad>[]> {
  const token = await metaToken();
  if (!token) throw new Error("Meta token missing. Add META_ACCESS_TOKEN (see Settings).");
  const params = new URLSearchParams({
    access_token: token,
    ad_type: "ALL",
    ad_active_status: q.activeStatus || "ALL",
    ad_reached_countries: JSON.stringify(q.countries),
    fields: FIELDS,
    limit: "100",
  });
  if (q.pageIds?.length) params.set("search_page_ids", JSON.stringify(q.pageIds.slice(0, 10)));
  else if (q.searchTerms) params.set("search_terms", q.searchTerms.slice(0, 100));
  else throw new Error("Give a page ID or search words.");

  const out: Partial<Ad>[] = [];
  let url: string | null = `${GRAPH()}/ads_archive?${params}`;
  const max = q.max ?? 300;
  while (url && out.length < max) {
    const res: Response = await fetch(url, { cache: "no-store" });
    const json = await res.json();
    if (json.error) throw new Error(`Meta: ${json.error.message}`);
    for (const a of (json.data || []) as MetaAd[]) out.push(normalizeMeta(a, q.countries));
    url = json.paging?.next || null;
  }
  // Meta returns each variation as its own ad. Count identical copy as "versions".
  const key = (a: Partial<Ad>) => `${a.page_id}|${(a.body || "").trim().slice(0, 160)}|${a.title || ""}`;
  const counts = new Map<string, number>();
  for (const a of out) counts.set(key(a), (counts.get(key(a)) || 0) + 1);
  for (const a of out) a.versions = counts.get(key(a)) || 1;
  return out;
}

function normalizeMeta(a: MetaAd, countries: string[]): Partial<Ad> {
  const caption = a.ad_creative_link_captions?.[0];
  const link = caption && /\./.test(caption) ? (caption.startsWith("http") ? caption : `https://${caption.toLowerCase()}`) : null;
  return {
    id: a.id,
    page_id: a.page_id || null,
    page_name: a.page_name || null,
    source: "meta",
    countries: countries.length > 5 ? "EU" : countries.join(","),
    start_date: a.ad_delivery_start_time ? new Date(a.ad_delivery_start_time).toISOString() : null,
    end_date: a.ad_delivery_stop_time ? new Date(a.ad_delivery_stop_time).toISOString() : null,
    is_active: a.ad_delivery_stop_time ? 0 : 1,
    versions: 1,
    eu_reach: a.eu_total_reach ?? null,
    platforms: (a.publisher_platforms || []).join(","),
    body: a.ad_creative_bodies?.[0] || null,
    title: a.ad_creative_link_titles?.[0] || null,
    link_url: link,
    cta: null,
    format: "text",
    media_url: null,
    thumb_url: null,
    landing_type: classifyLanding(link),
  };
}

/** Swap the short Graph Explorer token for a 60-day token and keep it in the database. */
export async function exchangeLongToken(): Promise<{ expiresInDays: number }> {
  const appId = process.env.META_APP_ID;
  const secret = process.env.META_APP_SECRET;
  const short = process.env.META_ACCESS_TOKEN;
  if (!appId || !secret || !short) throw new Error("Need META_APP_ID, META_APP_SECRET and META_ACCESS_TOKEN.");
  const p = new URLSearchParams({ grant_type: "fb_exchange_token", client_id: appId, client_secret: secret, fb_exchange_token: short });
  const res = await fetch(`${GRAPH()}/oauth/access_token?${p}`, { cache: "no-store" });
  const json = await res.json();
  if (json.error) throw new Error(`Meta: ${json.error.message}`);
  await setSetting("meta_long_token", json.access_token);
  const days = Math.round((json.expires_in || 5184000) / 86400);
  await setSetting("meta_token_expires", new Date(Date.now() + days * 86400000).toISOString());
  return { expiresInDays: days };
}

export async function metaStatus(): Promise<{ ok: boolean; message: string }> {
  const token = await metaToken();
  if (!token) return { ok: false, message: "Not connected" };
  try {
    const res = await fetch(`${GRAPH()}/me?access_token=${encodeURIComponent(token)}`, { cache: "no-store" });
    const json = await res.json();
    if (json.error) return { ok: false, message: json.error.message };
    const exp = await getSetting("meta_token_expires");
    return { ok: true, message: exp ? `Connected. Token renews by ${exp.slice(0, 10)}` : "Connected (short token: press Extend)" };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}
