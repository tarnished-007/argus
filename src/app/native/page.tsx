import { all } from "@/lib/db";
import { NATIVE_TYPES } from "@/lib/landing";
import type { AdWithSaved } from "@/lib/types";
import AdCard from "@/components/AdCard";
import { Empty, PageHeader } from "@/components/ui";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function NativePage({ searchParams }: { searchParams: Promise<{ type?: string; all?: string }> }) {
  const sp = await searchParams;
  const types = sp.type ? [sp.type] : NATIVE_TYPES;
  const ph = types.map(() => "?").join(",");
  const ads = await all<AdWithSaved>(
    `SELECT ads.*, saved.saved_at FROM ads LEFT JOIN saved ON saved.ad_id = ads.id WHERE ads.landing_type IN (${ph}) ${sp.all ? "" : "AND ads.is_active = 1"} ORDER BY ads.score DESC LIMIT 80`,
    types,
  );
  const counts = await all<{ landing_type: string; n: number }>(`SELECT landing_type, COUNT(*) n FROM ads WHERE is_active = 1 AND landing_type IS NOT NULL GROUP BY landing_type ORDER BY n DESC`);
  const pages = await all<{ host: string; link_url: string; n: number; best: number; page_name: string }>(
    `SELECT link_url, page_name, COUNT(*) n, MAX(score) best FROM ads WHERE landing_type IN (${NATIVE_TYPES.map(() => "?").join(",")}) AND link_url IS NOT NULL GROUP BY link_url ORDER BY n DESC, best DESC LIMIT 10`,
    NATIVE_TYPES,
  );
  const total = counts.reduce((s, c) => s + Number(c.n), 0);

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Native Ads" sub="Winning ads that send people to an article, listicle, quiz or story page first (an “advertorial”) instead of straight to the product. Brands only keep these running when the funnel converts." />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="card p-4">
          <div className="mb-3 text-sm font-semibold">Where competitor ads send traffic</div>
          <div className="space-y-2">
            {counts.map((c) => (
              <Link key={c.landing_type} href={NATIVE_TYPES.includes(c.landing_type) ? `/native?type=${c.landing_type}` : "#"} className="block text-sm">
                <div className="flex justify-between"><span className={NATIVE_TYPES.includes(c.landing_type) ? "font-medium text-violet-700" : ""}>{c.landing_type}</span><span className="tabular-nums text-muted">{c.n} · {Math.round((Number(c.n) / total) * 100)}%</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-zinc-100"><div className={`h-1.5 rounded-full ${NATIVE_TYPES.includes(c.landing_type) ? "bg-violet-500" : "bg-zinc-300"}`} style={{ width: `${(Number(c.n) / total) * 100}%` }} /></div>
              </Link>
            ))}
            {!counts.length && <p className="sub">No ads collected yet.</p>}
          </div>
        </div>
        <div className="card p-4">
          <div className="mb-2 text-sm font-semibold">Most-used advertorial pages</div>
          <ul className="space-y-2 text-sm">
            {pages.map((p) => (
              <li key={p.link_url}>
                <a href={p.link_url} target="_blank" rel="noreferrer" className="line-clamp-1 text-brand hover:underline">{p.link_url.replace(/^https?:\/\//, "")}</a>
                <div className="text-xs text-muted">{p.page_name} · {p.n} ads point here</div>
              </li>
            ))}
            {!pages.length && <p className="sub">None found yet.</p>}
          </ul>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-1 text-sm">
        <Link href="/native" className={`rounded-lg px-3 py-1.5 ${!sp.type ? "bg-ink text-white" : "text-muted hover:bg-white"}`}>All native</Link>
        {NATIVE_TYPES.map((t) => <Link key={t} href={`/native?type=${t}`} className={`rounded-lg px-3 py-1.5 ${sp.type === t ? "bg-ink text-white" : "text-muted hover:bg-white"}`}>{t}</Link>)}
      </div>
      <div className="mt-4">
        {ads.length ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{ads.map((a) => <AdCard key={a.id} ad={a} />)}</div>
        ) : (
          <Empty title="No native ads found yet">Refresh your competitors or search the Ad Library for terms like “I tried”, “reasons why” or “moms are switching”.</Empty>
        )}
      </div>
    </div>
  );
}
