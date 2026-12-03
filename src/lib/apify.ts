import { classifyLanding } from "./landing";
import type { Ad } from "./types";

const API = "https://api.apify.com/v2";
const actor = () => (process.env.APIFY_ACTOR || "curious_coder~facebook-ads-library-scraper").replace("/", "~");

export function apifyEnabled() {
  return !!process.env.APIFY_TOKEN;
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

/** Start a scrape run. Returns the run id; poll with apifyRun(). */
export async function apifyStart(urls: string[], count = 100): Promise<string> {
  const token = process.env.APIFY_TOKEN;
  if (!token) throw new Error("APIFY_TOKEN missing (see Settings).");
  const res = await fetch(`${API}/acts/${actor()}/runs?token=${token}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      urls: urls.map((url) => ({ url })),
      count,
      limitPerSource: count,
      scrapeAdDetails: false,
      "scrapePageAds.activeStatus": "all",
    }),
    cache: "no-store",
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`Apify: ${json?.error?.message || res.statusText}`);
  return json.data.id as string;
}

export async function apifyRun(runId: string): Promise<{ status: string; datasetId: string }> {
  const res = await fetch(`${API}/actor-runs/${runId}?token=${process.env.APIFY_TOKEN}`, { cache: "no-store" });
  const json = await res.json();
  if (!res.ok) throw new Error(`Apify: ${json?.error?.message || res.statusText}`);
  return { status: json.data.status, datasetId: json.data.defaultDatasetId };
}

export async function apifyItems(datasetId: string): Promise<Partial<Ad>[]> {
  const res = await fetch(`${API}/datasets/${datasetId}/items?clean=true&format=json&token=${process.env.APIFY_TOKEN}`, { cache: "no-store" });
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
