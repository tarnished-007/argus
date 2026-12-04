import Link from "next/link";
import { Megaphone, PackagePlus, PauseCircle, Tag } from "lucide-react";
import { all } from "@/lib/db";
import { Empty, PageHeader, Stat } from "@/components/ui";

export const dynamic = "force-dynamic";

type Kind = "ad" | "ended" | "launch" | "price";
type Ev = { kind: Kind; day: string; at: string; brand: string; title: string; detail: string; href: string; external?: boolean; image: string | null; hot?: boolean };

const KINDS: Record<Kind, { label: string; plural: string; icon: typeof Megaphone; tone: string }> = {
  ad: { label: "New ad", plural: "New ads", icon: Megaphone, tone: "bg-lime/15 text-lime border-lime/30" },
  ended: { label: "Ad stopped", plural: "Stopped ads", icon: PauseCircle, tone: "bg-white/10 text-white/70 border-white/15" },
  launch: { label: "Product launch", plural: "Launches", icon: PackagePlus, tone: "bg-violet-400/15 text-violet-300 border-violet-400/30" },
  price: { label: "Price change", plural: "Price changes", icon: Tag, tone: "bg-orange-400/15 text-orange-300 border-orange-400/30" },
};

const money = (n: number | null) => (n === null || n === undefined ? "-" : `$${n.toFixed(2)}`);
const clip = (s: string | null, n = 140) => (s || "").replace(/\s+/g, " ").trim().slice(0, n);
const dayLabel = (d: string) => {
  const today = new Date().toISOString().slice(0, 10);
  const yest = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (d === today) return "Today";
  if (d === yest) return "Yesterday";
  return new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
};

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ days?: string; brand?: string; type?: string }> }) {
  const sp = await searchParams;
  const days = [7, 30, 90].includes(Number(sp.days)) ? Number(sp.days) : 30;
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const type = (["ad", "ended", "launch", "price"] as const).find((k) => k === sp.type);

  const [newAds, ended, launches, prices, brands] = await Promise.all([
    all<{ id: string; brand: string; d: string; format: string | null; body: string | null; title: string | null; thumb_url: string | null; score: number; versions: number }>(
      `SELECT a.id, b.name brand, a.start_date d, a.format, a.body, a.title, a.thumb_url, a.score, a.versions FROM ads a JOIN brands b ON b.id = a.brand_id WHERE a.start_date >= ? ORDER BY a.start_date DESC LIMIT 400`, [since]),
    all<{ id: string; brand: string; d: string; start_date: string | null; body: string | null; title: string | null; thumb_url: string | null; score: number }>(
      `SELECT a.id, b.name brand, a.end_date d, a.start_date, a.body, a.title, a.thumb_url, a.score FROM ads a JOIN brands b ON b.id = a.brand_id WHERE a.is_active = 0 AND a.end_date >= ? ORDER BY a.end_date DESC LIMIT 200`, [since]),
    all<{ title: string; handle: string; domain: string; price_min: number; image: string | null; d: string; brand: string }>(
      `SELECT p.title, p.handle, p.domain, p.price_min, p.image, p.created_at d, COALESCE(b.name, s.name, p.domain) brand
       FROM store_products p LEFT JOIN stores s ON s.domain = p.domain LEFT JOIN brands b ON b.domain = p.domain
       WHERE p.created_at >= ? ORDER BY p.created_at DESC LIMIT 200`, [since]),
    all<{ title: string; handle: string; domain: string; image: string | null; price: number; compare_at: number | null; d: string; brand: string; prev: number | null }>(
      `SELECT p.title, p.handle, p.domain, p.image, h.price, h.compare_at, h.seen_at d, COALESCE(b.name, s.name, p.domain) brand,
         (SELECT h2.price FROM price_history h2 WHERE h2.product_key = h.product_key AND h2.seen_at < h.seen_at ORDER BY h2.seen_at DESC LIMIT 1) prev
       FROM price_history h JOIN store_products p ON p.id = h.product_key LEFT JOIN stores s ON s.domain = p.domain LEFT JOIN brands b ON b.domain = p.domain
       WHERE h.seen_at >= ? AND EXISTS (SELECT 1 FROM price_history h3 WHERE h3.product_key = h.product_key AND h3.seen_at < h.seen_at)
       ORDER BY h.seen_at DESC LIMIT 200`, [since]),
    all<{ name: string }>(`SELECT name FROM brands ORDER BY name`),
  ]);

  const evs: Ev[] = [
    ...newAds.map((a) => ({ kind: "ad" as const, day: a.d.slice(0, 10), at: a.d, brand: a.brand, title: clip(a.title || a.body, 90) || "Untitled ad", detail: [a.format, a.versions > 1 ? `${a.versions} versions` : "", clip(a.title ? a.body : "", 120)].filter(Boolean).join(" · "), href: `/ads/${a.id}`, image: a.thumb_url, hot: a.score >= 70 })),
    ...ended.map((a) => {
      const ran = a.start_date ? Math.max(1, Math.round((new Date(a.d).getTime() - new Date(a.start_date).getTime()) / 86400000)) : null;
      return { kind: "ended" as const, day: a.d.slice(0, 10), at: a.d, brand: a.brand, title: clip(a.title || a.body, 90) || "Untitled ad", detail: ran ? `Ran for ${ran} days` : "", href: `/ads/${a.id}`, image: a.thumb_url };
    }),
    ...launches.map((p) => ({ kind: "launch" as const, day: p.d.slice(0, 10), at: p.d, brand: p.brand, title: p.title, detail: `Launched at ${money(p.price_min)}`, href: `https://${p.domain}/products/${p.handle}`, external: true, image: p.image })),
    ...prices.filter((p) => p.prev !== null && p.prev !== p.price).map((p) => ({ kind: "price" as const, day: p.d.slice(0, 10), at: p.d, brand: p.brand, title: p.title, detail: `${money(p.prev)} → ${money(p.price)}${p.compare_at && p.compare_at > p.price ? ` (was ${money(p.compare_at)})` : ""}`, href: `https://${p.domain}/products/${p.handle}`, external: true, image: p.image, hot: (p.prev ?? 0) > p.price })),
  ];

  const filtered = evs.filter((e) => (!type || e.kind === type) && (!sp.brand || e.brand === sp.brand)).sort((a, b) => b.at.localeCompare(a.at));
  const groups = new Map<string, Ev[]>();
  for (const e of filtered.slice(0, 500)) groups.set(e.day, [...(groups.get(e.day) || []), e]);

  const perBrand = new Map<string, Record<Kind, number>>();
  for (const e of evs) {
    const r = perBrand.get(e.brand) || { ad: 0, ended: 0, launch: 0, price: 0 };
    r[e.kind]++;
    perBrand.set(e.brand, r);
  }
  const compare = [...perBrand.entries()].sort((a, b) => b[1].ad + b[1].launch - (a[1].ad + a[1].launch));
  const count = (k: Kind) => evs.filter((e) => e.kind === k).length;

  const qs = (o: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged = { days, brand: sp.brand, type, ...o };
    for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== "" && !(k === "days" && v === 30)) p.set(k, String(v));
    const s = p.toString();
    return s ? `/activity?${s}` : "/activity";
  };

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Activity Feed" sub="Everything your competitors did, day by day: new ads, ads they stopped, product launches and price changes." />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={`New ads · ${days}d`} value={count("ad")} accent />
        <Stat label="Ads stopped" value={count("ended")} />
        <Stat label="Product launches" value={count("launch")} />
        <Stat label="Price changes" value={count("price")} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        {[7, 30, 90].map((d) => <Link key={d} href={qs({ days: d })} className={`rounded-full px-3.5 py-1.5 ${days === d ? "tab-on" : "tab-off"}`}>{d} days</Link>)}
        <span className="mx-1 h-5 w-px bg-line" />
        <Link href={qs({ type: undefined })} className={`rounded-full px-3.5 py-1.5 ${!type ? "tab-on" : "tab-off"}`}>Everything</Link>
        {(Object.keys(KINDS) as Kind[]).map((k) => <Link key={k} href={qs({ type: k })} className={`rounded-full px-3.5 py-1.5 ${type === k ? "tab-on" : "tab-off"}`}>{KINDS[k].plural}</Link>)}
        {brands.length > 0 && <>
          <span className="mx-1 h-5 w-px bg-line" />
          <Link href={qs({ brand: undefined })} className={`rounded-full px-3.5 py-1.5 ${!sp.brand ? "tab-on" : "tab-off"}`}>All brands</Link>
          {brands.map((b) => <Link key={b.name} href={qs({ brand: b.name })} className={`rounded-full px-3.5 py-1.5 ${sp.brand === b.name ? "tab-on" : "tab-off"}`}>{b.name}</Link>)}
        </>}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          {groups.size === 0 && <Empty title="Nothing in this window yet">Activity shows up after competitors are refreshed. The daily refresh fills it automatically.</Empty>}
          {[...groups.entries()].map(([day, list]) => (
            <section key={day}>
              <div className="mb-2 flex items-baseline gap-2 px-1"><h2 className="text-sm font-semibold">{dayLabel(day)}</h2><span className="text-xs text-muted">{list.length} {list.length === 1 ? "event" : "events"}</span></div>
              <div className="card divide-y divide-line overflow-hidden">
                {list.map((e, i) => {
                  const K = KINDS[e.kind];
                  const inner = (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {e.image ? <img src={e.image} alt="" referrerPolicy="no-referrer" loading="lazy" className="h-12 w-12 shrink-0 rounded-lg object-cover" /> : <div className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-white/[0.06]"><K.icon size={18} className="text-muted" /></div>}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className={`chip ${K.tone}`}><K.icon size={12} /> {K.label}</span>
                          <span className="font-semibold text-fg">{e.brand}</span>
                          {e.hot && <span className="chip bg-lime text-lime-ink border-lime">{e.kind === "price" ? "Price drop" : "Winning"}</span>}
                        </div>
                        <div className="mt-1 line-clamp-1 text-sm font-medium">{e.title}</div>
                        {e.detail && <div className="line-clamp-1 text-xs text-muted">{e.detail}</div>}
                      </div>
                    </>
                  );
                  return e.external
                    ? <a key={i} href={e.href} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-4 py-3 hover:bg-white/5">{inner}</a>
                    : <Link key={i} href={e.href} className="flex items-center gap-3 px-4 py-3 hover:bg-white/5">{inner}</Link>;
                })}
              </div>
            </section>
          ))}
        </div>

        <div className="card h-fit overflow-hidden">
          <div className="border-b border-line px-4 py-3 text-sm font-semibold">Compare competitors · {days}d</div>
          {compare.length === 0 ? <p className="sub p-4">No activity yet.</p> : (
            <table className="w-full text-sm">
              <thead className="text-left text-[11px] text-muted"><tr><th className="px-4 py-2 font-medium">Brand</th><th className="px-1 font-medium" title="New ads">Ads</th><th className="px-1 font-medium" title="Ads stopped">Off</th><th className="px-1 font-medium" title="Product launches">New</th><th className="px-1 pr-4 font-medium" title="Price changes">Price</th></tr></thead>
              <tbody className="divide-y divide-line tabular-nums">
                {compare.map(([b, r]) => (
                  <tr key={b}><td className="px-4 py-2"><Link href={qs({ brand: b })} className="hover:underline">{b}</Link></td><td className="px-1 font-semibold text-lime">{r.ad}</td><td className="px-1 text-muted">{r.ended}</td><td className="px-1">{r.launch}</td><td className="px-1 pr-4">{r.price}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
