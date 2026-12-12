import { classifyLanding } from "./landing";
import type { Ad } from "./types";
import { checkKey, isCreditError, keyById, keyState, listKeys, markEmpty, markInvalid, markUsed, noKeyMessage, tokenFor, usableKeys } from "./apifyKeys";

const API = process.env.APIFY_API_BASE || "https://api.apify.com/v2"; // override only for local tests
const actor = () => (process.env.APIFY_ACTOR || "curious_coder~facebook-ads-library-scraper").replace("/", "~");

/** At least one Apify account is connected (Vercel key or keys added in Settings). */
export async function apifyReady() {
  return (await listKeys()).some((k) => keyState(k) !== "invalid");
}

export function adLibraryUrl(opts: { pageId?: string; query?: string; country: string; active?: boolean }) {
  const p = new URLSearchParams({
    active_status: opts.active === false ? "all" : "active",
    ad_type: "all",
    country: opts.country,
    media_type: "all",
  });
  if (opts.pageId) {
    p.set("view_all_page_id", opts.pageId);
    p.set("search_type", "page");
  } else {
    p.set("q", opts.query || "");
    p.set("search_type", "keyword_unordered");
  }
  return `https://www.facebook.com/ads/library/?${p}`;
}

/**
 * Start a scrape run on the first Apify account with credit left, moving on to the next account
 * when Apify refuses for lack of credit. Returns a run reference "<accountId>:<runId>";
 * poll it with apifyRun(), which reads the results with the same account.
 */
export async function apifyStart(urls: string[], count = 100): Promise<string> {
  const keys = await usableKeys();
  for (const k of keys) {
    const res = await fetch(`${API}/acts/${actor()}/runs`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${tokenFor(k)}` },
      body: JSON.stringify({
        urls: urls.map((url) => ({ url })),
        count,
        limitPerSource: count,
        scrapeAdDetails: false,
        "scrapePageAds.activeStatus": "all",
      }),
      cache: "no-store",
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.data?.id) {
      await markUsed(k.id);
      return `${k.id}:${json.data.id}`;
    }
    const msg = String(json?.error?.message || res.statusText);
    if (res.status === 401) { await markInvalid(k.id); continue; }
    if (isCreditError(res.status, msg, json?.error?.type)) { await markEmpty(k.id); continue; }
    throw new Error(`Apify: ${msg}`);
  }
  throw new Error(await noKeyMessage());
}

/** Runs started before accounts existed are plain run ids from the Vercel key. */
async function resolveRef(ref: string) {
  const i = ref.indexOf(":");
  const keyId = i > 0 ? ref.slice(0, i) : "env";
  const runId = i > 0 ? ref.slice(i + 1) : ref;
  const key = (await keyById(keyId)) || (await listKeys())[0];
  if (!key) throw new Error("The Apify account that started this scrape was removed.");
  return { key, runId };
}

export async function apifyRun(ref: string): Promise<{ status: string; datasetId: string; keyId: string }> {
  const { key, runId } = await resolveRef(ref);
  const res = await fetch(`${API}/actor-runs/${runId}`, { headers: { authorization: `Bearer ${tokenFor(key)}` }, cache: "no-store" });
  const json = await res.json();
  if (!res.ok) throw new Error(`Apify: ${json?.error?.message || res.statusText}`);
  const status = json.data.status as string;
  // A finished run used credit: refresh this account's balance (best effort).
  if (!["READY", "RUNNING"].includes(status)) await checkKey(key.id).catch(() => null);
  return { status, datasetId: json.data.defaultDatasetId, keyId: key.id };
}

export async function apifyItems(datasetId: string, keyId: string): Promise<Partial<Ad>[]> {
  const key = (await keyById(keyId)) || (await listKeys())[0];
  if (!key) throw new Error("No Apify account connected.");
  const res = await fetch(`${API}/datasets/${datasetId}/items?clean=true&format=json`, { headers: { authorization: `Bearer ${tokenFor(key)}` }, cache: "no-store" });
  if (!res.ok) throw new Error(`Apify: could not read the results (HTTP ${res.status})`);
  const items = (await res.json()) as Record<string, unknown>[];
  return items.map(normalizeApify).filter((a): a is Partial<Ad> => !!a?.id);
}

/* The scraper mirrors Meta's own JSON, sometimes in snake_case, sometimes camelCase. */
type Obj = Record<string, unknown>;
const pick = (o: Obj | undefined, ...keys: string[]): unknown => {
  if (!o) return undefined;
  for (const k of keys) if (o[k] !== undefined && o[k] !== null) return o[k];
  return undefined;
};
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : typeof v === "number" ? String(v) : null);
const toIso = (v: unknown): string | null => {
  if (v === undefined || v === null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isNaN(n) && n > 0) return new Date(n < 1e12 ? n * 1000 : n).toISOString();
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

export function normalizeApify(item: Obj): Partial<Ad> | null {
  const snap = (pick(item, "snapshot") as Obj) || {};
  const id = str(pick(item, "ad_archive_id", "adArchiveID", "adArchiveId", "adid", "ad_id", "id"));
  if (!id) return null;
  const cards = (pick(snap, "cards") as Obj[]) || [];
  const videos = (pick(snap, "videos") as Obj[]) || [];
  const images = (pick(snap, "images") as Obj[]) || [];
  const firstCard = cards[0] || {};
  const bodyObj = pick(snap, "body") as Obj | string | undefined;
  let body = typeof bodyObj === "string" ? bodyObj : str(pick(bodyObj as Obj, "text", "markup"));
  if (!body) body = str(pick(firstCard, "body"));
  if (body && /\{\{product\.\w+\}\}/.test(body)) body = str(pick(firstCard, "body")) || body;

  const video = videos[0] || (cards.find((c) => pick(c, "video_hd_url", "videoHdUrl")) as Obj | undefined);
  const mediaVideo = str(pick(video, "video_hd_url", "videoHdUrl", "video_sd_url", "videoSdUrl"));
  const thumb =
    str(pick(video, "video_preview_image_url", "videoPreviewImageUrl")) ||
    str(pick(images[0], "original_image_url", "originalImageUrl", "resized_image_url", "resizedImageUrl")) ||
    str(pick(firstCard, "original_image_url", "originalImageUrl", "resized_image_url", "resizedImageUrl", "video_preview_image_url", "videoPreviewImageUrl"));
  const displayFormat = String(pick(snap, "display_format", "displayFormat") || "").toUpperCase();
  const format: Ad["format"] = mediaVideo || displayFormat === "VIDEO" ? "video" : cards.length > 1 || displayFormat === "CAROUSEL" || displayFormat === "DCO" ? "carousel" : thumb ? "image" : "text";
  const link = str(pick(snap, "link_url", "linkUrl")) || str(pick(firstCard, "link_url", "linkUrl"));
  const isActive = pick(item, "is_active", "isActive");
  const platforms = pick(item, "publisher_platform", "publisherPlatform", "publisher_platforms");

  return {
    id,
    page_id: str(pick(item, "page_id", "pageID", "pageId")) || str(pick(snap, "page_id", "pageId")),
    page_name: str(pick(item, "page_name", "pageName")) || str(pick(snap, "page_name", "pageName")),
    source: "apify",
    start_date: toIso(pick(item, "start_date", "startDate", "start_date_formatted")),
    end_date: toIso(pick(item, "end_date", "endDate", "end_date_formatted")),
    is_active: isActive === false || isActive === "false" ? 0 : 1,
    versions: Number(pick(item, "collation_count", "collationCount") || 1) || 1,
    eu_reach: Number(pick(item, "eu_total_reach", "euTotalReach", "reach_estimate", "reachEstimate")) || null,
    platforms: Array.isArray(platforms) ? platforms.join(",").toLowerCase() : str(platforms),
    body,
    title: str(pick(snap, "title")) || str(pick(firstCard, "title")),
    link_url: link,
    cta: str(pick(snap, "cta_text", "ctaText")) || str(pick(firstCard, "cta_text", "ctaText")),
    format,
    media_url: mediaVideo || thumb,
    thumb_url: thumb,
    landing_type: classifyLanding(link),
  };
}
