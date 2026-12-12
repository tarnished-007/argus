import { all, nowIso, one, run, uid } from "./db";

/**
 * Client visits for the bell. Only the view-only (client) login is recorded, never the admin.
 * Page opens within 3 hours of each other belong to one visit; after 3 quiet hours a new one starts.
 */

const GAP_MS = 3 * 60 * 60 * 1000;
const MAX_PAGES = 200;

export type VisitPage = { p: string; t: string };
export type Visit = { id: string; started_at: string; last_at: string; pages: string; device: string | null; place: string | null; seen: number };

export function deviceFrom(ua: string) {
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Mac OS X|Macintosh/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
  return [os, browser].filter(Boolean).join(" · ") || "Unknown device";
}

export function placeFrom(h: Headers) {
  const dec = (v: string | null) => {
    if (!v) return "";
    try { return decodeURIComponent(v); } catch { return v; }
  };
  const city = dec(h.get("x-vercel-ip-city"));
  const country = dec(h.get("x-vercel-ip-country"));
  return [city, country].filter(Boolean).join(", ") || null;
}

export async function recordVisit(path: string, device: string, place: string | null) {
  const now = nowIso();
  const clean = path.split("?")[0].slice(0, 200) || "/";
  const last = await one<Visit>(`SELECT * FROM visits ORDER BY last_at DESC LIMIT 1`);
  if (last && Date.now() - new Date(last.last_at).getTime() < GAP_MS) {
    const pages = safePages(last.pages);
    if (pages[pages.length - 1]?.p !== clean) pages.push({ p: clean, t: now });
    await run(`UPDATE visits SET last_at = ?, pages = ?, device = COALESCE(device, ?), place = COALESCE(place, ?) WHERE id = ?`, [now, JSON.stringify(pages.slice(-MAX_PAGES)), device, place, last.id]);
    return;
  }
  await run(`INSERT INTO visits(id, started_at, last_at, pages, device, place, seen) VALUES(?,?,?,?,?,?,0)`, [uid(), now, now, JSON.stringify([{ p: clean, t: now }]), device, place]);
  // Keep half a year of history.
  await run(`DELETE FROM visits WHERE last_at < ?`, [new Date(Date.now() - 180 * 86400000).toISOString()]);
}

export function safePages(raw: string | null): VisitPage[] {
  try {
    const v = JSON.parse(raw || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export async function unseenCount() {
  return (await one<{ n: number }>(`SELECT COUNT(*) n FROM visits WHERE seen = 0`))?.n ?? 0;
}

export async function markAllSeen() {
  await run(`UPDATE visits SET seen = 1 WHERE seen = 0`);
}

const LABELS: Record<string, string> = {
  "/": "Dashboard",
  "/ads": "Ads Finder",
  "/brands": "Competitors",
  "/activity": "Activity Feed",
  "/native": "Native Ads",
  "/stores": "Store Spy",
  "/swipe": "Swipe File",
  "/tools/hooks": "Hook & Brief Lab",
  "/tools/roas": "ROAS Calculator",
};

export type VisitView = Omit<Visit, "pages"> & { pages: { label: string; href: string; t: string; ad: boolean }[] };

/** Recent visits with readable page names (ad pages show the brand and the ad's first words). */
export async function recentVisits(limit = 100): Promise<VisitView[]> {
  const rows = await all<Visit>(`SELECT * FROM visits ORDER BY last_at DESC LIMIT ?`, [limit]);
  const parsed = rows.map((r) => ({ ...r, list: safePages(r.pages) }));
  const adIds = [...new Set(parsed.flatMap((r) => r.list.map((x) => x.p.match(/^\/ads\/([^/]+)$/)?.[1]).filter((x): x is string => !!x)))];
  const ads = new Map<string, string>();
  for (let i = 0; i < adIds.length; i += 200) {
    const chunk = adIds.slice(i, i + 200);
    const found = await all<{ id: string; page_name: string | null; title: string | null; body: string | null }>(
      `SELECT id, page_name, title, body FROM ads WHERE id IN (${chunk.map(() => "?").join(",")})`, chunk);
    for (const a of found) {
      const words = (a.title || a.body || "").replace(/\s+/g, " ").trim().slice(0, 60);
      ads.set(a.id, [a.page_name || "Ad", words && `"${words}${words.length >= 60 ? "…" : ""}"`].filter(Boolean).join(": "));
    }
  }
  return parsed.map(({ list, ...r }) => ({
    ...r,
    pages: list.map((x) => {
      const adId = x.p.match(/^\/ads\/([^/]+)$/)?.[1];
      return { label: adId ? ads.get(adId) || "An ad" : LABELS[x.p] || x.p, href: x.p, t: x.t, ad: !!adId };
    }),
  }));
}
