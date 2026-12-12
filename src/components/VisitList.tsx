"use client";
import { useEffect, useMemo } from "react";
import Link from "next/link";
import { Eye, MapPin, MonitorSmartphone } from "lucide-react";
import { markVisitsSeen } from "@/app/actions";
import type { VisitView } from "@/lib/visits";

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const dayKey = (iso: string) => new Date(iso).toLocaleDateString("en-CA");
const dayLabel = (iso: string) => {
  const d = dayKey(iso);
  if (d === dayKey(new Date().toISOString())) return "Today";
  if (d === dayKey(new Date(Date.now() - 86400000).toISOString())) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
};
const length = (a: string, b: string) => {
  const m = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
  return m < 1 ? "under a minute" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

export default function VisitList({ visits }: { visits: VisitView[] }) {
  // Opening this page clears the red dot on the bell.
  useEffect(() => {
    if (visits.some((v) => !v.seen)) markVisitsSeen().then(() => window.dispatchEvent(new Event("argus:visits-seen"))).catch(() => {});
  }, [visits]);

  const groups = useMemo(() => {
    const m = new Map<string, VisitView[]>();
    for (const v of visits) m.set(dayKey(v.started_at), [...(m.get(dayKey(v.started_at)) || []), v]);
    return [...m.values()];
  }, [visits]);

  return (
    <div className="space-y-5">
      {groups.map((list) => (
        <section key={list[0].id}>
          <h2 className="mb-2 px-1 text-sm font-semibold">{dayLabel(list[0].started_at)}</h2>
          <div className="space-y-3">
            {list.map((v) => {
              const ads = v.pages.filter((p) => p.ad).length;
              return (
                <div key={v.id} className="card p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Eye size={16} className="text-lime" />
                    <span className="font-semibold">The client opened Argus</span>
                    <span className="text-sm text-muted">{time(v.started_at)}{v.last_at !== v.started_at && ` to ${time(v.last_at)}`}</span>
                    {!v.seen && <span className="chip border-lime bg-lime text-lime-ink">New</span>}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                    <span>{v.pages.length} {v.pages.length === 1 ? "page" : "pages"}{ads ? `, ${ads} ${ads === 1 ? "ad" : "ads"}` : ""} · {length(v.started_at, v.last_at)}</span>
                    {v.device && <span className="inline-flex items-center gap-1"><MonitorSmartphone size={12} /> {v.device}</span>}
                    {v.place && <span className="inline-flex items-center gap-1"><MapPin size={12} /> {v.place}</span>}
                  </div>
                  <ol className="mt-3 space-y-1 border-l border-line pl-3 text-sm">
                    {v.pages.map((p, i) => (
                      <li key={i} className="flex gap-3">
                        <span className="w-16 shrink-0 tabular-nums text-xs leading-5 text-muted">{time(p.t)}</span>
                        <Link href={p.href} className="min-w-0 truncate hover:underline">{p.label}</Link>
                      </li>
                    ))}
                  </ol>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
