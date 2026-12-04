import Link from "next/link";
import { all } from "@/lib/db";
import type { Brand } from "@/lib/types";
import { AddBrand, DeleteBrand, EditBrand, RefreshBrand } from "@/components/BrandForms";
import { Empty, PageHeader, fmtDate } from "@/components/ui";
import { isAdmin } from "@/lib/role";

export const dynamic = "force-dynamic";

type Row = Brand & { active: number; total: number; winners: number; fresh: number; longest: string | null; videos: number };

export default async function BrandsPage() {
  const admin = await isAdmin();
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
  const brands = await all<Row>(
    `SELECT b.*,
       SUM(CASE WHEN a.is_active = 1 THEN 1 ELSE 0 END) active,
       COUNT(a.id) total,
       SUM(CASE WHEN a.is_active = 1 AND a.score >= 70 THEN 1 ELSE 0 END) winners,
       SUM(CASE WHEN a.start_date >= ? THEN 1 ELSE 0 END) fresh,
       SUM(CASE WHEN a.is_active = 1 AND a.format = 'video' THEN 1 ELSE 0 END) videos,
       MIN(CASE WHEN a.is_active = 1 THEN a.start_date END) longest
     FROM brands b LEFT JOIN ads a ON a.brand_id = b.id
     GROUP BY b.id ORDER BY b.is_own DESC, b.name`,
    [weekAgo],
  );

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Competitors" sub="Your watchlist. Refresh a brand to pull every live ad. The app remembers when each ad first appeared, so you see what is new and what got switched off." />
      {admin && <AddBrand />}
      <details className="mt-3 text-sm text-muted">
        <summary className="cursor-pointer select-none">How do I find a brand&apos;s Facebook Page ID?</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>Open facebook.com/ads/library, choose “All ads” and search the brand.</li>
          <li>Click the brand under “Advertisers”.</li>
          <li>Copy the number after <code>view_all_page_id=</code> in the address bar.</li>
        </ol>
        <p className="mt-2">Countries: <b>US</b> and other non-EU markets come from the scraper (Apify). <b>GB</b> and <b>EU</b> also use the free Meta API, which adds EU reach numbers.</p>
      </details>

      <div className="mt-6 space-y-3">
        {brands.length === 0 && <Empty title="No competitors yet">Add Souper Cubes, Bentgo, Little Spoon, The Family Freezer and your own brand to start.</Empty>}
        {brands.map((b) => (
          <div key={b.id} className="card flex flex-wrap items-center gap-4 p-4">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-lime/10 text-base font-semibold text-lime">{b.name.slice(0, 1)}</div>
            <div className="min-w-48 flex-1">
              <div className="flex items-center gap-2">
                <Link href={`/ads?brand=${b.id}&scope=watchlist`} className="font-semibold hover:underline">{b.name}</Link>
                {b.is_own ? <span className="chip bg-lime text-lime-ink border-lime">Us</span> : null}
                {b.category && <span className="chip bg-white/10 text-white/70 border-white/15">{b.category}</span>}
              </div>
              <div className="mt-0.5 text-xs text-muted">
                {b.countries} · {b.page_ids ? `${b.page_ids.split(",").length} page(s)` : `search “${b.search_terms || b.name}”`} {b.domain && `· ${b.domain}`} · refreshed {fmtDate(b.last_synced_at)}
              </div>
            </div>
            <div className="grid grid-cols-5 gap-4 text-center text-xs text-muted">
              <div><div className="text-lg font-semibold text-fg tabular-nums">{b.active || 0}</div>active</div>
              <div><div className="text-lg font-semibold text-emerald-400 tabular-nums">{b.winners || 0}</div>winners</div>
              <div><div className="text-lg font-semibold text-fg tabular-nums">{b.fresh || 0}</div>new 7d</div>
              <div><div className="text-lg font-semibold text-fg tabular-nums">{b.active ? Math.round(((b.videos || 0) / b.active) * 100) : 0}%</div>video</div>
              <div><div className="text-lg font-semibold text-fg tabular-nums">{b.longest ? Math.round((Date.now() - new Date(b.longest).getTime()) / 86400000) : 0}d</div>oldest live</div>
            </div>
            <div className="flex items-start gap-2">
              {admin && <>
                <EditBrand brand={b} />
                <RefreshBrand id={b.id} pending={!!b.pending_run} />
                <DeleteBrand id={b.id} />
              </>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
