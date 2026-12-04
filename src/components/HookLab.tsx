"use client";
import { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import clsx from "clsx";
import { briefPrompt, hooksPrompt, type PromptAd } from "@/lib/prompts";
import { CopyPrompt, OpenClaude } from "@/components/Breakdown";

type Ref = PromptAd & { id: string };

const ANGLES = ["Allergy & special-diet parents", "Healthier than store-bought bars", "Saves money vs packaged snacks", "Kids make it themselves", "Batch prep once a week", "Gift for parents", "Real ingredients you choose"];
const FORMATS = ["UGC talking head", "Creator demo", "Mum day-in-the-life", "Street interview", "Before/after", "ASMR making", "Founder story", "Text-on-screen mashup"];

export default function HookLab({ refs, profile }: { refs: Ref[]; profile: string }) {
  const [tab, setTab] = useState<"hooks" | "brief">("hooks");
  const [angle, setAngle] = useState(ANGLES[0]);
  const [audience, setAudience] = useState("Parents of kids with allergies");
  const [format, setFormat] = useState(FORMATS[0]);
  const [count, setCount] = useState(10);
  const [length, setLength] = useState(30);
  const [notes, setNotes] = useState("");
  const [picked, setPicked] = useState<string[]>([]);

  const prompt = useMemo(() => {
    const chosen = refs.filter((r) => picked.includes(r.id));
    return tab === "hooks"
      ? hooksPrompt({ angle, audience, format, count, refs: chosen }, profile)
      : briefPrompt({ angle, audience, format, length, notes, refs: chosen }, profile);
  }, [tab, angle, audience, format, count, length, notes, picked, refs, profile]);

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <div className="card space-y-4 p-5">
        <div className="flex rounded-full bg-black/25 border border-line p-1 text-sm">
          {(["hooks", "brief"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={clsx("flex-1 rounded-full py-1.5 font-medium", tab === t ? "tab-on" : "tab-off")}>{t === "hooks" ? "Hooks" : "Full brief"}</button>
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
              <label key={r.id} className={clsx("flex cursor-pointer items-center gap-2 rounded-lg p-1.5 text-xs", picked.includes(r.id) && "bg-lime/10")}>
                <input type="checkbox" checked={picked.includes(r.id)} onChange={() => setPicked((p) => (p.includes(r.id) ? p.filter((x) => x !== r.id) : [...p, r.id]))} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {r.thumb_url ? <img src={r.thumb_url} alt="" referrerPolicy="no-referrer" className="h-8 w-8 rounded object-cover" /> : <div className="h-8 w-8 rounded bg-white/10" />}
                <span className="min-w-0"><b className="block truncate">{r.page_name}</b><span className="line-clamp-1 text-muted">{r.body || r.title}</span></span>
              </label>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <CopyPrompt prompt={prompt} className="btn-brand flex-1" />
          <OpenClaude />
        </div>
        <p className="text-xs text-muted">Paste it into your Claude app. Your brand profile from Settings is already included.</p>
      </div>

      <div className="card flex min-h-72 flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold"><Sparkles size={15} className="text-lime" /> Prompt preview</div>
          <CopyPrompt prompt={prompt} label="Copy" className="btn-ghost" />
        </div>
        <pre className="flex-1 overflow-auto whitespace-pre-wrap p-5 font-mono text-xs leading-relaxed text-sub">{prompt}</pre>
      </div>
    </div>
  );
}
