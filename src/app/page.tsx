import Link from "next/link";
import { ArrowRight, Check, Circle } from "lucide-react";
import { all, one } from "@/lib/db";
import { connections } from "@/lib/connections";
import type { AdWithSaved } from "@/lib/types";
import AdCard from "@/components/AdCard";
import { PageHeader, Stat } from "@/components/ui";
import { BrandBars, FormatDonut } from "@/components/Charts";

export const dynamic = "force-dynamic";

const SELECT = `SELECT ads.*, saved.saved_at FROM ads LEFT JOIN saved ON saved.ad_id = ads.id`;

export default async function Dashboard() {
  const conn = await connections();
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
  const fortnight = new Date(Date.now() - 14 * 86400000).toISOString();
  const [counts, winners, rising, perBrand, formats] = await Promise.all([
    one<{ brands: number; active: number; fresh: number; win: number; saved: number }>(
      `SELECT (SELECT COUNT(*) FROM brands) brands,
              (SELECT COUNT(*) FROM ads WHERE is_active = 1 AND brand_id IS NOT NULL) active,
              (SELECT COUNT(*) FROM ads WHERE brand_id IS NOT NULL AND start_date >= ?) fresh,
              (SELECT COUNT(*) FROM ads WHERE brand_id IS NOT NULL AND is_active = 1 AND score >= 70) win,
              (SELECT COUNT(*) FROM saved) saved`,
      [weekAgo],
    ),
    all<AdWithSaved>(`${SELECT} WHERE ads.is_active = 1 AND ads.brand_id IS NOT NULL ORDER BY ads.score DESC LIMIT 8`),
    all<AdWithSaved>(`${SELECT} WHERE ads.is_active = 1 AND ads.brand_id IS NOT NULL AND ads.start_date >= ? ORDER BY ads.versions DESC, ads.start_date DESC LIMIT 4`, [fortnight]),
    all<{ name: string; active: number; winners: number }>(
      `SELECT b.name, SUM(CASE WHEN a.is_active = 1 THEN 1 ELSE 0 END) active, SUM(CASE WHEN a.is_active = 1 AND a.score >= 70 THEN 1 ELSE 0 END) winners
       FROM brands b LEFT JOIN ads a ON a.brand_id = b.id GROUP BY b.id ORDER BY active DESC LIMIT 12`,
    ),
    all<{ name: string; value: number }>(`SELECT COALESCE(format,'text') name, COUNT(*) value FROM ads WHERE is_active = 1 AND brand_id IS NOT NULL GROUP BY format ORDER BY value DESC`),
  ]);

  const setup = [
    { done: conn.meta, label: "Connect the Meta Ad Library API (free, EU/UK ads)", href: "/settings" },
    { done: conn.apify, label: "Connect Apify (US ads with videos)", href: "/settings" },
    { done: conn.claude, label: "Connect Claude (ad breakdowns, hooks and briefs)", href: "/settings" },
    { done: (counts?.brands ?? 0) > 0, label: "Add competitors to your watchlist", href: "/brands" },
  ];
  const setupLeft = setup.filter((s) => !s.done).length;

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-3 inline-flex rounded-full inner px-3 py-1 text-xs text-sub">{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })}</div>
      <PageHeader title="What's winning" accent="right now." sub="What your competitors are running, and which ads are worth learning from." />

      {setupLeft > 0 && (
        <div className="card mb-6 p-5">
          <div className="mb-3 text-sm font-semibold">Get set up · {setup.length - setupLeft} of {setup.length} done</div>
          <ul className="grid gap-2 md:grid-cols-2">
            {setup.map((s) => (
              <li key={s.label}>
                <Link href={s.href} className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm hover:bg-white/5">
                  {s.done ? <Check size={16} className="text-emerald-400" /> : <Circle size={16} className="text-white/25" />}
                  <span className={s.done ? "text-muted line-through" : ""}>{s.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Competitors tracked" value={counts?.brands ?? 0} />
        <Stat label="Active ads" value={counts?.active ?? 0} />
        <Stat label="New this week" value={counts?.fresh ?? 0} hint="launched in the last 7 days" />
        <Stat label="Proven winners" value={counts?.win ?? 0} hint="score 70+" accent />
        <Stat label="In swipe file" value={counts?.saved ?? 0} />
      </div>

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Top ads to learn from</h2>
          <Link href="/ads?sort=score" className="flex items-center gap-1 text-sm text-muted hover:text-fg">See all <ArrowRight size={14} /></Link>
        </div>
        {winners.length ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{winners.map((a) => <AdCard key={a.id} ad={a} />)}</div>
        ) : (
          <div className="card p-6 text-sm text-muted">No ads yet. Add a competitor and press Refresh to pull their ads.</div>
        )}
      </section>

      {rising.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-1 text-lg font-semibold">Rising fast</h2>
          <p className="sub mb-3">Launched in the last 2 weeks and already duplicated many times. Brands only scale what works.</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{rising.map((a) => <AdCard key={a.id} ad={a} />)}</div>
        </section>
      )}

      {perBrand.length > 0 && (
        <section className="mt-8 grid gap-4 lg:grid-cols-3">
          <div className="card p-5 lg:col-span-2">
            <h3 className="mb-3 text-sm font-semibold">Ad volume by competitor</h3>
            <BrandBars data={perBrand.map((b) => ({ ...b, active: Number(b.active || 0), winners: Number(b.winners || 0) }))} />
          </div>
          <div className="card p-5">
            <h3 className="mb-3 text-sm font-semibold">Format mix (active ads)</h3>
            {formats.length ? <FormatDonut data={formats.map((f) => ({ name: String(f.name), value: Number(f.value) }))} /> : <p className="sub">No data yet.</p>}
          </div>
        </section>
      )}
    </div>
  );
}
