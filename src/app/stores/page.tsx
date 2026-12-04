import Link from "next/link";
import { all, one } from "@/lib/db";
import { AddStore, StoreActions } from "@/components/StoreForms";
import { Empty, PageHeader, Stat, fmtDate } from "@/components/ui";
import { isAdmin } from "@/lib/role";

export const dynamic = "force-dynamic";

type Store = { domain: string; name: string; last_synced_at: string | null; error: string | null; products: number };
type P = { id: string; title: string; handle: string; product_type: string; price_min: number; price_max: number; compare_at: number | null; variants: number; available: number; image: string | null; created_at: string; published_at: string; updated_at: string; tags: string };

const money = (n: number | null | undefined) => (n === null || n === undefined ? "-" : `$${n.toFixed(2)}`);

export default async function StoresPage({ searchParams }: { searchParams: Promise<{ store?: string; sort?: string }> }) {
  const sp = await searchParams;
  const admin = await isAdmin();
  const stores = await all<Store>(`SELECT s.*, (SELECT COUNT(*) FROM store_products p WHERE p.domain = s.domain) products FROM stores s ORDER BY s.name`);
  const current = sp.store || stores.find((s) => s.products > 0)?.domain;
  const order = { newest: "created_at DESC", price: "price_min DESC", cheap: "price_min ASC", sale: "(COALESCE(compare_at,0) - price_min) DESC", updated: "updated_at DESC" }[sp.sort || "newest"] || "created_at DESC";
  const products = current ? await all<P>(`SELECT * FROM store_products WHERE domain = ? ORDER BY ${order}`, [current]) : [];
  const store = stores.find((s) => s.domain === current);
  const changes = current
    ? await all<{ title: string; price: number; compare_at: number | null; seen_at: string; prev: number | null }>(
        `SELECT p.title, h.price, h.compare_at, h.seen_at,
           (SELECT h2.price FROM price_history h2 WHERE h2.product_key = h.product_key AND h2.seen_at < h.seen_at ORDER BY h2.seen_at DESC LIMIT 1) prev
         FROM price_history h JOIN store_products p ON p.id = h.product_key
         WHERE p.domain = ? AND EXISTS (SELECT 1 FROM price_history h3 WHERE h3.product_key = h.product_key AND h3.seen_at < h.seen_at)
         ORDER BY h.seen_at DESC LIMIT 12`,
        [current],
      )
    : [];
  const stats = current
    ? await one<{ avg: number; minp: number; maxp: number; onsale: number; new30: number; new90: number }>(
        `SELECT AVG(price_min) avg, MIN(price_min) minp, MAX(price_max) maxp,
           SUM(CASE WHEN compare_at > price_min THEN 1 ELSE 0 END) onsale,
           SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) new30,
           SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) new90
         FROM store_products WHERE domain = ?`,
        [new Date(Date.now() - 30 * 86400000).toISOString(), new Date(Date.now() - 90 * 86400000).toISOString(), current],
      )
    : null;
  const types = current ? await all<{ t: string; n: number }>(`SELECT COALESCE(NULLIF(product_type,''),'Other') t, COUNT(*) n FROM store_products WHERE domain = ? GROUP BY t ORDER BY n DESC LIMIT 8`, [current]) : [];
  const recent = Date.now() - 30 * 86400000;

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Store Spy" sub="See a competitor's full catalogue, prices, discounts and new launches. Refresh it regularly and every price change gets logged." />
      {admin && <AddStore />}
      {stores.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1 text-sm">
          {stores.map((s) => (
            <Link key={s.domain} href={`/stores?store=${s.domain}`} className={`rounded-full px-3.5 py-1.5 ${current === s.domain ? "tab-on" : "tab-off"}`}>{s.name} <span className="opacity-60">{s.products || ""}</span></Link>
          ))}
        </div>
      )}
      {!store ? (
        <div className="mt-6"><Empty title="No stores yet">Add a competitor&apos;s website above. Works with any Shopify store (most DTC brands).</Empty></div>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <a href={`https://${store.domain}`} target="_blank" rel="noreferrer" className="text-lg font-semibold hover:underline">{store.domain}</a>
              <div className="text-xs text-muted">Last refreshed {fmtDate(store.last_synced_at)}{store.error && <span className="text-rose-400"> · {store.error}</span>}</div>
            </div>
            {admin && <StoreActions domain={store.domain} />}
          </div>
          {stats && products.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
              <Stat label="Products" value={products.length} />
              <Stat label="Average price" value={money(stats.avg)} />
              <Stat label="Price range" value={`$${Math.floor(stats.minp ?? 0)}–${Math.ceil(stats.maxp ?? 0)}`} />
              <Stat label="On sale now" value={stats.onsale || 0} hint={`${Math.round(((stats.onsale || 0) / products.length) * 100)}% of catalogue`} accent />
              <Stat label="Launched last 30d" value={stats.new30 || 0} />
              <Stat label="Launched last 90d" value={stats.new90 || 0} />
            </div>
          )}
          <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_300px]">
            <div className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 text-sm">
                <span className="font-semibold">Catalogue</span>
                <div className="flex gap-1 text-xs">
                  {[["newest", "Newest"], ["sale", "Biggest discount"], ["price", "Highest price"], ["cheap", "Lowest price"], ["updated", "Recently updated"]].map(([k, l]) => (
                    <Link key={k} href={`/stores?store=${store.domain}&sort=${k}`} className={`rounded-md px-2 py-1 ${(sp.sort || "newest") === k ? "bg-white/10 text-fg" : "text-muted"}`}>{l}</Link>
                  ))}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="text-left text-xs text-muted"><tr><th className="px-4 py-2 font-medium">Product</th><th className="px-2 font-medium">Price</th><th className="px-2 font-medium">Was</th><th className="px-2 font-medium">Variants</th><th className="px-2 font-medium">Launched</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {products.map((p) => {
                      const off = p.compare_at && p.compare_at > p.price_min ? Math.round((1 - p.price_min / p.compare_at) * 100) : 0;
                      return (
                        <tr key={p.id} className="hover:bg-white/5">
                          <td className="px-4 py-2">
                            <a href={`https://${store.domain}/products/${p.handle}`} target="_blank" rel="noreferrer" className="flex items-center gap-3">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              {p.image ? <img src={`${p.image}${p.image.includes("?") ? "&" : "?"}width=96`} alt="" className="h-10 w-10 rounded-lg object-cover" loading="lazy" /> : <div className="h-10 w-10 rounded-lg bg-white/10" />}
                              <span className="min-w-0">
                                <span className="line-clamp-1 font-medium">{p.title}</span>
                                <span className="text-xs text-muted">{p.product_type || " "}{!p.available && " · sold out"}</span>
                              </span>
                              {new Date(p.created_at).getTime() > recent && <span className="chip bg-emerald-400/15 text-emerald-300 border-emerald-400/30">New</span>}
                            </a>
                          </td>
                          <td className="px-2 tabular-nums">{money(p.price_min)}{p.price_max > p.price_min && <span className="text-muted">–{p.price_max.toFixed(0)}</span>}</td>
                          <td className="px-2 tabular-nums text-muted">{off ? <><s>{money(p.compare_at)}</s> <span className="font-medium text-hot">-{off}%</span></> : "-"}</td>
                          <td className="px-2 tabular-nums">{p.variants}</td>
                          <td className="px-2 text-muted">{fmtDate(p.created_at)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="space-y-4">
              <div className="card p-4">
                <div className="mb-2 text-sm font-semibold">Catalogue mix</div>
                <ul className="space-y-1.5 text-sm">
                  {types.map((t) => (
                    <li key={t.t}>
                      <div className="flex justify-between"><span className="truncate">{t.t}</span><span className="text-muted tabular-nums">{t.n}</span></div>
                      <div className="mt-1 h-1.5 rounded-full bg-white/10"><div className="h-1.5 rounded-full bg-lime" style={{ width: `${(t.n / products.length) * 100}%` }} /></div>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="card p-4">
                <div className="mb-2 text-sm font-semibold">Price changes</div>
                {changes.length ? (
                  <ul className="space-y-2 text-sm">
                    {changes.map((c, i) => (
                      <li key={i}><div className="line-clamp-1">{c.title}</div><div className="text-xs text-muted">{money(c.prev)} → <b className={c.prev && c.price < c.prev ? "text-hot" : "text-fg"}>{money(c.price)}</b> · {fmtDate(c.seen_at)}</div></li>
                    ))}
                  </ul>
                ) : (
                  <p className="sub">None yet. Changes show up here after the next refreshes (it runs daily automatically).</p>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
