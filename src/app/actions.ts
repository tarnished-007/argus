"use server";
import { revalidatePath } from "next/cache";
import { all, nowIso, one, run, setSetting, uid } from "@/lib/db";
import { checkBrandRun, syncBrand, upsertAds } from "@/lib/ingest";
import { exchangeLongToken, metaSearch, EU_COUNTRIES, metaToken } from "@/lib/meta";
import { adLibraryUrl, apifyEnabled, apifyItems, apifyRun, apifyStart } from "@/lib/apify";
import { cleanDomain, syncStore } from "@/lib/shopify";
import { adAsReference, analyzeAd, generateBrief, generateHooks } from "@/lib/claude";
import type { Ad, Brand } from "@/lib/types";

type Result<T = unknown> = { ok: true; data?: T; message?: string } | { ok: false; error: string };
// Accepts plain IDs or pasted Ad Library / Facebook URLs ("...view_all_page_id=123...") and keeps only the numbers.
const cleanPageIds = (raw: string) =>
  [...new Set(raw.split(/[\s,;]+/).map((x) => (x.match(/view_all_page_id=(\d+)/)?.[1] ?? x.match(/\d{5,}/)?.[0] ?? "")).filter(Boolean))].join(",");
const fail = (e: unknown): { ok: false; error: string } => ({ ok: false, error: e instanceof Error ? e.message : String(e) });

export async function toggleSave(adId: string) {
  const existing = await one(`SELECT ad_id FROM saved WHERE ad_id = ?`, [adId]);
  if (existing) await run(`DELETE FROM saved WHERE ad_id = ?`, [adId]);
  else await run(`INSERT INTO saved(ad_id, saved_at) VALUES(?, ?)`, [adId, nowIso()]);
  revalidatePath("/swipe");
}

export async function updateSaved(adId: string, board: string, notes: string) {
  await run(`INSERT INTO saved(ad_id, saved_at, board, notes) VALUES(?,?,?,?) ON CONFLICT(ad_id) DO UPDATE SET board = excluded.board, notes = excluded.notes`, [adId, nowIso(), board, notes]);
  revalidatePath("/swipe");
}

export async function addBrand(form: FormData): Promise<Result> {
  try {
    const name = String(form.get("name") || "").trim();
    if (!name) return { ok: false, error: "Name is required" };
    const pageIds = cleanPageIds(String(form.get("page_ids") || ""));
    const domain = cleanDomain(String(form.get("domain") || ""));
    await run(
      `INSERT INTO brands(id, name, page_ids, search_terms, domain, countries, category, is_own, created_at) VALUES(?,?,?,?,?,?,?,?,?)`,
      [uid(), name, pageIds, String(form.get("search_terms") || "").trim(), domain, String(form.get("countries") || "US").toUpperCase(), String(form.get("category") || ""), form.get("is_own") ? 1 : 0, nowIso()],
    );
    if (domain) await run(`INSERT INTO stores(domain, name) VALUES(?, ?) ON CONFLICT(domain) DO NOTHING`, [domain, name]);
    revalidatePath("/brands");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function updateBrand(id: string, form: FormData): Promise<Result> {
  try {
    const name = String(form.get("name") || "").trim();
    if (!name) return { ok: false, error: "Name is required" };
    const domain = cleanDomain(String(form.get("domain") || ""));
    await run(`UPDATE brands SET name=?, page_ids=?, search_terms=?, domain=?, countries=?, category=?, is_own=? WHERE id=?`, [
      name, cleanPageIds(String(form.get("page_ids") || "")), String(form.get("search_terms") || "").trim(),
      domain, String(form.get("countries") || "US").toUpperCase().replace(/\s/g, ""), String(form.get("category") || "").trim(), form.get("is_own") ? 1 : 0, id,
    ]);
    if (domain) await run(`INSERT INTO stores(domain, name) VALUES(?, ?) ON CONFLICT(domain) DO NOTHING`, [domain, name]);
    revalidatePath("/brands");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteBrand(id: string) {
  await run(`DELETE FROM brands WHERE id = ?`, [id]);
  await run(`UPDATE ads SET brand_id = NULL WHERE brand_id = ?`, [id]);
  revalidatePath("/brands");
}

export async function refreshBrand(id: string): Promise<Result> {
  try {
    const brand = await one<Brand>(`SELECT * FROM brands WHERE id = ?`, [id]);
    if (!brand) return { ok: false, error: "Brand not found" };
    const r = await syncBrand(brand);
    revalidatePath("/brands");
    if (r.status === "error") return { ok: false, error: r.message };
    return { ok: true, data: r.status, message: r.message };
  } catch (e) {
    return fail(e);
  }
}

export async function pollBrand(id: string): Promise<Result> {
  try {
    const r = await checkBrandRun(id);
    if (r.status === "done") revalidatePath("/", "layout");
    if (r.status === "error") return { ok: false, error: r.message };
    return { ok: true, data: r.status, message: r.message };
  } catch (e) {
    return fail(e);
  }
}

/** Live keyword search in the Ad Library. */
export async function liveSearch(query: string, country: string): Promise<Result<{ ids?: string[]; runId?: string }>> {
  try {
    if (!query.trim()) return { ok: false, error: "Type something to search" };
    const c = country.toUpperCase();
    if (c !== "US" && (await metaToken())) {
      const ads = await metaSearch({ searchTerms: query, countries: c === "EU" ? EU_COUNTRIES : [c], max: 200 });
      await upsertAds(ads, null);
      return { ok: true, data: { ids: ads.map((a) => a.id!) }, message: `${ads.length} ads from the official Meta API` };
    }
    if (apifyEnabled()) {
      const runId = await apifyStart([adLibraryUrl({ query, country: c === "EU" ? "ALL" : c })], 120);
      return { ok: true, data: { runId }, message: "Scraping the Ad Library…" };
    }
    return { ok: false, error: c === "US" ? "US ads need the Apify key (Settings). The free Meta API only covers EU/UK ads." : "Connect Meta or Apify first (Settings)." };
  } catch (e) {
    return fail(e);
  }
}

export async function pollSearch(runId: string): Promise<Result<{ ids?: string[]; status: string }>> {
  try {
    const r = await apifyRun(runId);
    if (["READY", "RUNNING"].includes(r.status)) return { ok: true, data: { status: "pending" } };
    if (r.status !== "SUCCEEDED") return { ok: false, error: `Search ${r.status.toLowerCase()}` };
    const ads = await apifyItems(r.datasetId);
    await upsertAds(ads, null);
    return { ok: true, data: { status: "done", ids: ads.map((a) => a.id!) }, message: `${ads.length} ads found` };
  } catch (e) {
    return fail(e);
  }
}

export async function addStore(domain: string, name?: string): Promise<Result> {
  try {
    const r = await syncStore(domain, name);
    revalidatePath("/stores");
    return { ok: true, message: `${r.count} products loaded`, data: r.domain };
  } catch (e) {
    return fail(e);
  }
}

export async function removeStore(domain: string) {
  await run(`DELETE FROM stores WHERE domain = ?`, [domain]);
  await run(`DELETE FROM store_products WHERE domain = ?`, [domain]);
  revalidatePath("/stores");
}

export async function analyze(adId: string): Promise<Result> {
  try {
    const ad = await one<Ad>(`SELECT * FROM ads WHERE id = ?`, [adId]);
    if (!ad) return { ok: false, error: "Ad not found" };
    const out = await analyzeAd(ad);
    await run(
      `INSERT INTO saved(ad_id, saved_at, analysis, analyzed_at) VALUES(?,?,?,?) ON CONFLICT(ad_id) DO UPDATE SET analysis = excluded.analysis, analyzed_at = excluded.analyzed_at`,
      [adId, nowIso(), JSON.stringify(out), nowIso()],
    );
    revalidatePath(`/ads/${adId}`);
    revalidatePath("/swipe");
    return { ok: true, data: out };
  } catch (e) {
    return fail(e);
  }
}

async function refs(ids: string[]) {
  if (!ids.length) return [];
  const ads = await all<Ad>(`SELECT * FROM ads WHERE id IN (${ids.map(() => "?").join(",")})`, ids);
  return ads.map(adAsReference);
}

export async function makeHooks(input: { angle: string; audience: string; format: string; count: number; refIds: string[] }): Promise<Result> {
  try {
    const out = await generateHooks({ ...input, references: await refs(input.refIds) });
    await run(`INSERT INTO generations(id, kind, input, output, created_at) VALUES(?,?,?,?,?)`, [uid(), "hooks", JSON.stringify(input), JSON.stringify(out), nowIso()]);
    return { ok: true, data: out };
  } catch (e) {
    return fail(e);
  }
}

export async function makeBrief(input: { angle: string; audience: string; format: string; length: number; notes: string; refIds: string[] }): Promise<Result> {
  try {
    const out = await generateBrief({ ...input, references: await refs(input.refIds) });
    await run(`INSERT INTO generations(id, kind, input, output, created_at) VALUES(?,?,?,?,?)`, [uid(), "brief", JSON.stringify(input), JSON.stringify(out), nowIso()]);
    return { ok: true, data: out };
  } catch (e) {
    return fail(e);
  }
}

export async function saveProfile(text: string) {
  await setSetting("brand_profile", text);
  revalidatePath("/settings");
}

export async function extendMetaToken(): Promise<Result> {
  try {
    const r = await exchangeLongToken();
    revalidatePath("/settings");
    return { ok: true, message: `Token extended for ${r.expiresInDays} days` };
  } catch (e) {
    return fail(e);
  }
}

export async function saveBackground(input: { kind: "upload" | "url" | "default" | "none"; data?: string; url?: string; dim?: number }): Promise<Result> {
  try {
    if (input.kind === "upload") {
      if (!input.data || !/^data:image\/(jpeg|png|webp);base64,/.test(input.data)) return { ok: false, error: "Pick a JPG, PNG or WebP image" };
      if (input.data.length > 3_500_000) return { ok: false, error: "Image is too large" };
      await setSetting("bg_data", input.data);
    }
    if (input.kind === "url") {
      if (!input.url || !/^https:\/\//.test(input.url)) return { ok: false, error: "Use an https:// image link" };
      await setSetting("bg_url", input.url);
    }
    await setSetting("bg_kind", input.kind);
    await setSetting("bg_version", String(Date.now()));
    if (typeof input.dim === "number") await setSetting("bg_dim", String(Math.max(10, Math.min(90, Math.round(input.dim)))));
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function saveDim(dim: number, blur?: number) {
  await setSetting("bg_dim", String(Math.max(0, Math.min(90, Math.round(dim)))));
  if (typeof blur === "number") await setSetting("bg_blur", String(Math.max(0, Math.min(20, Math.round(blur)))));
  revalidatePath("/", "layout");
}
