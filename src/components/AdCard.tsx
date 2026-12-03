import Link from "next/link";
import { Play, Images, Type, ExternalLink } from "lucide-react";
import type { AdWithSaved } from "@/lib/types";
import { AdMeta, ScoreRing, StatusBadge } from "./ui";
import SaveButton from "./SaveButton";

export default function AdCard({ ad }: { ad: AdWithSaved }) {
  const Icon = ad.format === "video" ? Play : ad.format === "carousel" ? Images : Type;
  return (
    <div className="card group flex flex-col overflow-hidden transition hover:shadow-[0_8px_30px_rgba(15,17,21,0.08)]">
      <Link href={`/ads/${ad.id}`} className="relative block aspect-[4/5] overflow-hidden bg-zinc-100">
        {ad.thumb_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={ad.thumb_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
        ) : (
          <div className="flex h-full flex-col justify-between bg-gradient-to-br from-brand-soft to-white p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-brand">{ad.page_name}</div>
            <p className="line-clamp-[8] text-sm leading-relaxed text-ink/80">{ad.body || ad.title || "No text"}</p>
            <div className="text-[11px] text-muted">{ad.source === "meta" ? "EU/UK ad · text only" : "No preview"} · open for details</div>
          </div>
        )}
        <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
          <StatusBadge ad={ad} />
          {ad.landing_type && ["Advertorial", "Listicle", "Quiz", "Blog"].includes(ad.landing_type) && <span className="chip bg-violet-100 text-violet-800 border-violet-200">{ad.landing_type}</span>}
        </div>
        <div className="absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-full bg-black/55 text-white backdrop-blur"><Icon size={13} /></div>
        <div className="absolute bottom-2.5 right-2.5 rounded-full bg-white/95 shadow"><ScoreRing score={ad.score} /></div>
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{ad.page_name || "Unknown"}</div>
            <div className="truncate text-xs text-muted">{ad.title || ad.cta || ad.landing_type || ""}</div>
          </div>
          <SaveButton adId={ad.id} saved={!!ad.saved_at} compact />
        </div>
        {ad.thumb_url && <p className="line-clamp-2 text-xs leading-relaxed text-ink/70">{ad.body}</p>}
        <div className="mt-auto flex items-center justify-between pt-1">
          <AdMeta ad={ad} />
          <a href={`https://www.facebook.com/ads/library/?id=${ad.id}`} target="_blank" rel="noreferrer" className="text-muted hover:text-ink" title="Open in Meta Ad Library"><ExternalLink size={14} /></a>
        </div>
      </div>
    </div>
  );
}
