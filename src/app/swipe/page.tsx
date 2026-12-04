import Link from "next/link";
import { Sparkles } from "lucide-react";
import { all } from "@/lib/db";
import type { AdWithSaved } from "@/lib/types";
import AdCard from "@/components/AdCard";
import SavedNotes from "@/components/SavedNotes";
import { Empty, PageHeader } from "@/components/ui";

function hookType(raw: string) {
  try { return JSON.parse(raw).hook_type as string; } catch { return raw.match(/Hook type:\s*(.+)/i)?.[1]?.slice(0, 40) || "saved"; }
}

export const dynamic = "force-dynamic";

export default async function SwipePage({ searchParams }: { searchParams: Promise<{ board?: string }> }) {
  const { board } = await searchParams;
  const boards = (await all<{ board: string; n: number }>(`SELECT COALESCE(board,'Inspiration') board, COUNT(*) n FROM saved GROUP BY board ORDER BY n DESC`));
  const ads = await all<AdWithSaved & { board: string; notes: string }>(
    `SELECT ads.*, saved.saved_at, saved.analysis, saved.board, saved.notes FROM saved JOIN ads ON ads.id = saved.ad_id ${board ? "WHERE saved.board = ?" : ""} ORDER BY saved.saved_at DESC`,
    board ? [board] : [],
  );
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Swipe File" sub="Ads worth stealing from. Sort them into boards (hooks, UGC, offers, allergy angle…), add notes, and run an AI breakdown on any ad.">
        <Link href="/tools/hooks" className="btn-brand"><Sparkles size={15} /> Turn into hooks & briefs</Link>
      </PageHeader>
      <div className="mb-4 flex flex-wrap gap-1 text-sm">
        <Link href="/swipe" className={`rounded-full px-3.5 py-1.5 ${!board ? "tab-on" : "tab-off"}`}>All</Link>
        {boards.map((b) => (
          <Link key={b.board} href={`/swipe?board=${encodeURIComponent(b.board)}`} className={`rounded-full px-3.5 py-1.5 ${board === b.board ? "tab-on" : "tab-off"}`}>{b.board} <span className="opacity-60">{b.n}</span></Link>
        ))}
      </div>
      {ads.length ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {ads.map((a) => (
            <div key={a.id} className="flex flex-col">
              <AdCard ad={a} />
              <div className="card -mt-3 rounded-t-none border-t-0 pt-2">
                {a.analysis && <div className="px-3 pt-2 text-[11px] font-medium text-lime">✦ Breakdown ready · {hookType(a.analysis)}</div>}
                <SavedNotes adId={a.id} board={a.board || "Inspiration"} notes={a.notes || ""} boards={boards.map((b) => b.board)} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty title="Nothing saved yet" action={{ href: "/ads", label: "Find ads" }}>Press the bookmark on any ad to save it here.</Empty>
      )}
    </div>
  );
}
