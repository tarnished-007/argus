import Link from "next/link";
import { all } from "@/lib/db";
import type { AdWithSaved, Brand } from "@/lib/types";
import AdCard from "@/components/AdCard";
import LiveSearch from "@/components/LiveSearch";
import { Empty, PageHeader } from "@/components/ui";
import { isAdmin } from "@/lib/role";

export const dynamic = "force-dynamic";
type SP = Record<string, string | undefined>;

export default async function AdsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const where: string[] = [];
  const args: (string | number)[] = [];
  const scope = sp.scope || "watchlist";
  if (scope === "watchlist") where.push("ads.brand_id IS NOT NULL");
  if (sp.brand) { where.push("ads.brand_id = ?"); args.push(sp.brand); }
  if ((sp.status || "active") === "active") where.push("ads.is_active = 1");
  if (sp.status === "winners") where.push("ads.is_active = 1 AND ads.score >= 70");
  if (sp.format) { where.push("ads.format = ?"); args.push(sp.format); }
  if (sp.landing) { where.push("ads.landing_type = ?"); args.push(sp.landing); }
  if (sp.minDays) { where.push("ads.start_date <= ?"); args.push(new Date(Date.now() - Number(sp.minDays) * 86400000).toISOString()); }
  if (sp.q) { where.push("(ads.body LIKE ? OR ads.title LIKE ? OR ads.page_name LIKE ?)"); args.push(`%${sp.q}%`, `%${sp.q}%`, `%${sp.q}%`); }
  const order = { score: "ads.score DESC", days: "ads.start_date ASC", versions: "ads.versions DESC", newest: "ads.start_date DESC" }[sp.sort || "score"] || "ads.score DESC";
  const page = Math.max(1, Number(sp.page || 1));
  const ads = await all<AdWithSaved>(
    `SELECT ads.*, saved.saved_at FROM ads LEFT JOIN saved ON saved.ad_id = ads.id ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY ${order} LIMIT 61 OFFSET ?`,
    [...args, (page - 1) * 60],
  );
  const brands = await all<Brand>(`SELECT id, name FROM brands ORDER BY name`);
  const qs = (patch: SP) => {
    const p = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/ads?${p}`;
  };

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Ads Finder" sub="Every ad is ranked by a winning score: how long it has run, how many versions the brand made, whether it is still live, and its EU reach." />
      {(await isAdmin()) && <LiveSearch />}

      <form className="mt-4 flex flex-wrap items-end gap-2" action="/ads">
        <input type="hidden" name="scope" value={scope} />
        <div className="w-full sm:w-56"><label className="label">Text</label><input name="q" defaultValue={sp.q} className="input" placeholder="Filter by words" /></div>
        <div><label className="label">Competitor</label>
          <select name="brand" defaultValue={sp.brand} className="input"><option value="">All</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
        <div><label className="label">Status</label>
          <select name="status" defaultValue={sp.status || "active"} className="input"><option value="active">Active</option><option value="winners">Winners only</option><option value="all">All, incl. ended</option></select></div>
        <div><label className="label">Format</label>
          <select name="format" defaultValue={sp.format} className="input"><option value="">Any</option><option value="video">Video</option><option value="image">Image</option><option value="carousel">Carousel</option><option value="text">Text only</option></select></div>
        <div><label className="label">Running at least</label>
          <select name="minDays" defaultValue={sp.minDays} className="input"><option value="">Any</option><option value="7">7 days</option><option value="30">30 days</option><option value="60">60 days</option><option value="90">90 days</option></select></div>
        <div><label className="label">Sort</label>
          <select name="sort" defaultValue={sp.sort || "score"} className="input"><option value="score">Winning score</option><option value="days">Longest running</option><option value="versions">Most versions</option><option value="newest">Newest</option></select></div>
        <button className="btn-ghost">Apply</button>
      </form>

      <div className="mt-3 flex gap-1 text-sm">
        {[["watchlist", "My competitors"], ["search", "Everything found"]].map(([k, l]) => (
          <Link key={k} href={qs({ scope: k, page: undefined })} className={`rounded-full px-3.5 py-1.5 ${scope === k ? "tab-on" : "tab-off"}`}>{l}</Link>
        ))}
      </div>

      <div className="mt-4">
        {ads.length ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{ads.slice(0, 60).map((a) => <AdCard key={a.id} ad={a} />)}</div>
        ) : (
          <Empty title="No ads match yet" action={{ href: "/brands", label: "Add competitors" }}>Search the Ad Library above, or add competitors and refresh them.</Empty>
        )}
      </div>
      <div className="mt-6 flex justify-center gap-2">
        {page > 1 && <Link className="btn-ghost" href={qs({ page: String(page - 1) })}>Previous</Link>}
        {ads.length > 60 && <Link className="btn-ghost" href={qs({ page: String(page + 1) })}>Next</Link>}
      </div>
    </div>
  );
}
