import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { one } from "@/lib/db";
import { brandProfile } from "@/lib/claude";
import { breakdownPrompt } from "@/lib/prompts";
import { isAdmin } from "@/lib/role";
import { daysRunning } from "@/lib/score";
import type { Ad } from "@/lib/types";
import Breakdown from "@/components/Breakdown";
import SaveButton from "@/components/SaveButton";
import { fmtDate, fmtNum, ScoreRing, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function AdPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ad = await one<Ad & { saved_at: string | null; analysis: string | null }>(
    `SELECT ads.*, saved.saved_at, saved.analysis FROM ads LEFT JOIN saved ON saved.ad_id = ads.id WHERE ads.id = ?`, [id],
  );
  if (!ad) notFound();
  const [profile, admin] = await Promise.all([brandProfile(), isAdmin()]);
  const isVideo = ad.format === "video" && ad.media_url && ad.media_url !== ad.thumb_url;
  const facts: [string, React.ReactNode][] = [
    ["Started", fmtDate(ad.start_date)],
    ["Days running", daysRunning(ad)],
    ["Versions", ad.versions],
    ["EU reach", fmtNum(ad.eu_reach)],
    ["Platforms", ad.platforms?.replace(/,/g, ", ") || "-"],
    ["CTA", ad.cta || "-"],
    ["Landing page", ad.landing_type || "-"],
    ["Source", ad.source === "meta" ? "Official Meta API" : "Ad Library scrape"],
  ];
  return (
    <div className="mx-auto max-w-6xl">
      <Link href="/ads" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft size={14} /> Ads Finder</Link>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
        <div className="space-y-4">
          <div className="card overflow-hidden">
            {isVideo ? (
              <video src={ad.media_url!} poster={ad.thumb_url || undefined} controls playsInline className="aspect-[4/5] w-full bg-black object-contain" />
            ) : ad.thumb_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={ad.thumb_url} alt="" referrerPolicy="no-referrer" className="w-full" />
            ) : (
              <div className="bg-gradient-to-br from-white/[0.07] to-white/[0.02] p-6 text-sm leading-relaxed whitespace-pre-line">{ad.body}</div>
            )}
          </div>
          <div className="flex gap-2">
            {admin && <SaveButton adId={ad.id} saved={!!ad.saved_at} />}
            <a className="btn-ghost" href={`https://www.facebook.com/ads/library/?id=${ad.id}`} target="_blank" rel="noreferrer"><ExternalLink size={15} /> Ad Library</a>
            {isVideo && <a className="btn-ghost" href={ad.media_url!} target="_blank" rel="noreferrer" download>Download</a>}
          </div>
          {isVideo && <p className="text-xs text-muted">Facebook video links expire after a while. Download the ones you want to keep.</p>}
        </div>

        <div className="space-y-4">
          <div className="card p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-medium uppercase tracking-wider text-muted">{ad.page_name}</div>
                <h1 className="mt-1 text-xl font-semibold">{ad.title || "Untitled ad"}</h1>
                <div className="mt-2"><StatusBadge ad={ad} /></div>
              </div>
              <ScoreRing score={ad.score} size={64} />
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
              {facts.map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="mt-0.5 font-medium">{v}</dd></div>)}
            </dl>
            {ad.body && <p className="mt-5 whitespace-pre-line border-t border-line pt-4 text-sm leading-relaxed">{ad.body}</p>}
            {ad.link_url && <a href={ad.link_url} target="_blank" rel="noreferrer" className="mt-3 block truncate text-xs text-lime hover:underline">{ad.link_url}</a>}
          </div>
          <Breakdown
            adId={ad.id}
            initial={ad.analysis}
            canEdit={admin}
            prompt={breakdownPrompt({ ...ad, days: daysRunning(ad), library_url: `https://www.facebook.com/ads/library/?id=${ad.id}` }, profile)}
          />
        </div>
      </div>
    </div>
  );
}
