"use client";
import { useState } from "react";
import { Copy, Loader2, Sparkles } from "lucide-react";
import clsx from "clsx";
import { makeBrief, makeHooks } from "@/app/actions";

type Ref = { id: string; page_name: string; body: string; title: string; thumb_url: string | null };
type Hooks = { hooks: { hook: string; type: string; first_frame: string; why: string }[] };
type Brief = { title: string; concept: string; angle: string; audience: string; format: string; length_seconds: number; hooks: string[]; scenes: { time: string; visual: string; voiceover: string; on_screen_text: string }[]; cta: string; footage_needed: string[]; diversity_note: string };

const ANGLES = ["Allergy & special-diet parents", "Healthier than store-bought bars", "Saves money vs packaged snacks", "Kids make it themselves", "Batch prep once a week", "Gift for parents", "Real ingredients you choose"];
const FORMATS = ["UGC talking head", "Creator demo", "Mum day-in-the-life", "Street interview", "Before/after", "ASMR making", "Founder story", "Text-on-screen mashup"];

function briefText(b: Brief) {
  return [
    `${b.title}`, `Concept: ${b.concept}`, `Angle: ${b.angle}`, `Audience: ${b.audience}`, `Format: ${b.format} · ~${b.length_seconds}s`, "",
    "Hooks:", ...b.hooks.map((h, i) => `${i + 1}. ${h}`), "",
    "Script:", ...b.scenes.map((s) => `[${s.time}] VISUAL: ${s.visual}\n  VO: ${s.voiceover}\n  TEXT: ${s.on_screen_text}`), "",
    `CTA: ${b.cta}`, `Footage needed: ${b.footage_needed.join("; ")}`, `Diversity: ${b.diversity_note}`,
  ].join("\n");
}

export default function HookLab({ refs, enabled }: { refs: Ref[]; enabled: boolean }) {
  const [tab, setTab] = useState<"hooks" | "brief">("hooks");
  const [angle, setAngle] = useState(ANGLES[0]);
  const [audience, setAudience] = useState("Parents of kids with allergies");
  const [format, setFormat] = useState(FORMATS[0]);
  const [count, setCount] = useState(10);
  const [length, setLength] = useState(30);
  const [notes, setNotes] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [hooks, setHooks] = useState<Hooks | null>(null);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [copied, setCopied] = useState("");

  const copy = (t: string, k: string) => { navigator.clipboard.writeText(t); setCopied(k); setTimeout(() => setCopied(""), 1200); };

  async function go() {
    setBusy(true); setErr("");
    const r = tab === "hooks"
      ? await makeHooks({ angle, audience, format, count, refIds: picked })
      : await makeBrief({ angle, audience, format, length, notes, refIds: picked });
    if (!r.ok) setErr(r.error);
    else if (tab === "hooks") setHooks(r.data as Hooks);
    else setBrief(r.data as Brief);
    setBusy(false);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <div className="card space-y-4 p-5">
        <div className="flex rounded-xl bg-zinc-100 p-1 text-sm">
          {(["hooks", "brief"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={clsx("flex-1 rounded-lg py-1.5 font-medium", tab === t ? "bg-white shadow-sm" : "text-muted")}>{t === "hooks" ? "Hooks" : "Full brief"}</button>
          ))}
        </div>
        <div><label className="label">Angle</label><input list="angles" className="input" value={angle} onChange={(e) => setAngle(e.target.value)} /><datalist id="angles">{ANGLES.map((a) => <option key={a} value={a} />)}</datalist></div>
        <div><label className="label">Audience</label><input className="input" value={audience} onChange={(e) => setAudience(e.target.value)} /></div>
        <div><label className="label">Format</label><input list="formats" className="input" value={format} onChange={(e) => setFormat(e.target.value)} /><datalist id="formats">{FORMATS.map((a) => <option key={a} value={a} />)}</datalist></div>
        {tab === "hooks" ? (
          <div><label className="label">How many hooks</label><input type="number" min={3} max={30} className="input" value={count} onChange={(e) => setCount(parseInt(e.target.value) || 10)} /></div>
        ) : (
          <>
            <div><label className="label">Length (seconds)</label><input type="number" className="input" value={length} onChange={(e) => setLength(parseInt(e.target.value) || 30)} /></div>
            <div><label className="label">Notes for the brief</label><textarea className="input min-h-20" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Use real press footage, 1:1 and 9:16, safe zones…" /></div>
          </>
        )}
        <div>
          <label className="label">Inspiration from your swipe file ({picked.length} picked)</label>
          <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-line p-1">
            {refs.length === 0 && <p className="p-2 text-xs text-muted">Save ads to your swipe file to use them here.</p>}
            {refs.map((r) => (
              <label key={r.id} className={clsx("flex cursor-pointer items-center gap-2 rounded-lg p-1.5 text-xs", picked.includes(r.id) && "bg-brand-soft")}>
                <input type="checkbox" checked={picked.includes(r.id)} onChange={() => setPicked((p) => (p.includes(r.id) ? p.filter((x) => x !== r.id) : [...p, r.id]))} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {r.thumb_url ? <img src={r.thumb_url} alt="" referrerPolicy="no-referrer" className="h-8 w-8 rounded object-cover" /> : <div className="h-8 w-8 rounded bg-zinc-100" />}
                <span className="min-w-0"><b className="block truncate">{r.page_name}</b><span className="line-clamp-1 text-muted">{r.body || r.title}</span></span>
              </label>
            ))}
          </div>
        </div>
        <button onClick={go} disabled={busy || !enabled} className="btn-brand w-full">{busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} {busy ? "Writing…" : tab === "hooks" ? "Generate hooks" : "Write the brief"}</button>
        {!enabled && <p className="text-xs text-muted">Add the Claude key in Settings to turn this on.</p>}
        {err && <p className="text-xs text-rose-600">{err}</p>}
      </div>

      <div>
        {tab === "hooks" && hooks && (
          <div className="space-y-2">
            <div className="flex justify-end"><button className="btn-ghost" onClick={() => copy(hooks.hooks.map((h, i) => `${i + 1}. ${h.hook} (${h.type})\n   First frame: ${h.first_frame}`).join("\n"), "all")}><Copy size={14} /> {copied === "all" ? "Copied" : "Copy all"}</button></div>
            {hooks.hooks.map((h, i) => (
              <div key={i} className="card group p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="text-base font-semibold leading-snug">“{h.hook}”</div>
                  <button onClick={() => copy(h.hook, String(i))} className="text-muted hover:text-ink"><Copy size={14} /></button>
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-xs"><span className="chip bg-brand-soft text-brand border-brand/20">{h.type}</span></div>
                <div className="mt-2 text-sm"><span className="text-muted">First frame:</span> {h.first_frame}</div>
                <div className="mt-1 text-xs text-muted">{h.why}</div>
              </div>
            ))}
          </div>
        )}
        {tab === "brief" && brief && (
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <div className="font-semibold">{brief.title}</div>
              <button className="btn-ghost" onClick={() => copy(briefText(brief), "brief")}><Copy size={14} /> {copied === "brief" ? "Copied" : "Copy brief"}</button>
            </div>
            <div className="space-y-4 p-5 text-sm">
              <p>{brief.concept}</p>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[["Angle", brief.angle], ["Audience", brief.audience], ["Format", brief.format], ["Length", `~${brief.length_seconds}s`]].map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>)}
              </dl>
              <div><div className="label">Hook options</div><ol className="list-decimal space-y-1 pl-5">{brief.hooks.map((h, i) => <li key={i}>{h}</li>)}</ol></div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="text-left text-xs text-muted"><tr><th className="py-2 pr-3 font-medium">Time</th><th className="pr-3 font-medium">Visual</th><th className="pr-3 font-medium">Voiceover</th><th className="font-medium">On-screen text</th></tr></thead>
                  <tbody className="divide-y divide-line align-top">
                    {brief.scenes.map((s, i) => <tr key={i}><td className="py-2 pr-3 text-muted tabular-nums">{s.time}</td><td className="py-2 pr-3">{s.visual}</td><td className="py-2 pr-3">{s.voiceover}</td><td className="py-2">{s.on_screen_text}</td></tr>)}
                  </tbody>
                </table>
              </div>
              <div><div className="label">CTA</div><p>{brief.cta}</p></div>
              <div><div className="label">Footage needed</div><ul className="list-disc pl-5">{brief.footage_needed.map((f, i) => <li key={i}>{f}</li>)}</ul></div>
              <div className="rounded-xl bg-brand-soft p-3 text-xs"><b>Creative diversity:</b> {brief.diversity_note}</div>
            </div>
          </div>
        )}
        {!(tab === "hooks" ? hooks : brief) && (
          <div className="card grid h-full min-h-72 place-items-center p-10 text-center text-sm text-muted">
            <div><Sparkles className="mx-auto mb-3 text-brand" />Pick an angle and a few saved ads, then generate.</div>
          </div>
        )}
      </div>
    </div>
  );
}
