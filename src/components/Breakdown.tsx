"use client";
import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { analyze } from "@/app/actions";
import type { Breakdown as B } from "@/lib/types";

export default function Breakdown({ adId, initial, enabled }: { adId: string; initial: B | null; enabled: boolean }) {
  const [data, setData] = useState<B | null>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function run() {
    setBusy(true);
    setErr("");
    const r = await analyze(adId);
    if (r.ok) setData(r.data as B);
    else setErr(r.error);
    setBusy(false);
  }

  if (!data)
    return (
      <div className="card p-5">
        <div className="text-sm font-semibold">AI creative breakdown</div>
        <p className="sub mt-1">Claude reads the ad and explains the hook, angle, format, audience and structure, then adapts it for your brand.</p>
        <button onClick={run} disabled={busy || !enabled} className="btn-brand mt-4">
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} {busy ? "Analysing…" : "Break down this ad"}
        </button>
        {!enabled && <p className="mt-2 text-xs text-muted">Add the Claude key in Settings to turn this on.</p>}
        {err && <p className="mt-2 text-xs text-rose-400">{err}</p>}
      </div>
    );

  const rows: [string, string][] = [
    ["Hook", data.hook], ["Hook type", data.hook_type], ["First frame", data.first_frame], ["Angle", data.angle], ["Format", data.format],
    ["Creator", data.creator_type], ["Audience", data.audience], ["Awareness", data.awareness_level], ["Emotion", data.emotional_driver], ["Offer", data.offer], ["CTA", data.cta],
  ];
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-line bg-lime/10 px-5 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold"><Sparkles size={15} className="text-lime" /> AI creative breakdown</div>
        <button onClick={run} disabled={busy} className="text-xs text-muted hover:text-fg">{busy ? "Re-analysing…" : "Re-run"}</button>
      </div>
      <dl className="divide-y divide-line">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[110px_1fr] gap-3 px-5 py-2.5 text-sm"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      <div className="space-y-4 border-t border-line p-5 text-sm">
        <div><div className="label">Structure</div><ol className="list-decimal space-y-1 pl-5">{data.structure.map((s, i) => <li key={i}>{s}</li>)}</ol></div>
        <div><div className="label">Why it works</div><p>{data.why_it_works}</p></div>
        <div><div className="label">Watch-outs</div><p>{data.watch_outs}</p></div>
        <div className="rounded-xl border border-lime/25 bg-lime/10 p-4 text-fg">
          <div className="mb-1 text-xs font-medium text-white/60">How we could use it</div>
          <p>{data.adaptation_for_our_brand}</p>
          <div className="mt-3 text-xs font-medium text-white/60">Hook ideas for us</div>
          <ul className="mt-1 space-y-1">{data.hook_ideas_for_our_brand.map((h, i) => <li key={i}>“{h}”</li>)}</ul>
        </div>
      </div>
    </div>
  );
}
