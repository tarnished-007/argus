"use client";
import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { extendMetaToken, saveBackground, saveDim, saveProfile, saveRefreshDays } from "@/app/actions";

export function ExtendToken() {
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-2">
      <button className="btn-ghost" disabled={pending} onClick={() => start(async () => { const r = await extendMetaToken(); setMsg(r.ok ? r.message || "Done" : r.error); })}>
        {pending && <Loader2 size={14} className="animate-spin" />} Extend to 60 days
      </button>
      {msg && <span className="text-xs text-muted">{msg}</span>}
    </div>
  );
}

const REFRESH = [[1, "Every day"], [3, "Every 3 days"], [7, "Every week"], [14, "Every 2 weeks"], [0, "Off (manual only)"]] as const;

export function RefreshForm({ days, brands, accounts = 1 }: { days: number; brands: number; accounts?: number }) {
  const [d, setD] = useState(days);
  const [pending, start] = useTransition();
  const runs = d ? 30 / d : 0;
  const ads = Math.round(brands * 150 * runs);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <select className="input w-auto" value={d} disabled={pending} onChange={(e) => { const v = Number(e.target.value); setD(v); start(() => saveRefreshDays(v)); }}>
        {REFRESH.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <span className="text-xs text-muted">
        {d ? <>About {ads.toLocaleString("en-US")} ads a month for {brands} competitors ≈ <b className="text-fg">${((ads / 1000) * 0.75).toFixed(2)}</b> of Apify credit ({accounts} free {accounts === 1 ? "account gives" : "accounts give"} ${accounts * 5} a month).</> : "Competitors only refresh when you press Refresh."}
      </span>
    </div>
  );
}

export function ProfileForm({ initial }: { initial: string }) {
  const [text, setText] = useState(initial);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div>
      <textarea className="input min-h-40 text-sm leading-relaxed" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="mt-2 flex items-center gap-2">
        <button className="btn-primary" disabled={pending} onClick={() => start(async () => { await saveProfile(text); setSaved(true); setTimeout(() => setSaved(false), 1500); })}>Save profile</button>
        {saved && <span className="text-xs text-muted">Saved</span>}
      </div>
    </div>
  );
}

export function BackgroundForm({ current, dim: initialDim, blur: initialBlur }: { current: string | null; dim: number; blur: number }) {
  const [dim, setDim] = useState(initialDim);
  const [blur, setBlur] = useState(initialBlur);
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();

  function resize(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 2200 / img.width);
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = () => reject(new Error("Could not read that image"));
      img.src = URL.createObjectURL(file);
    });
  }

  const done = (r: { ok: boolean; error?: string }) => { setMsg(r.ok ? "Background updated" : r.error || "Failed"); router.refresh(); };

  return (
    <div className="grid gap-5 md:grid-cols-[240px_1fr]">
      <div className="aspect-video overflow-hidden rounded-2xl border border-line bg-black/30">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {current ? <img src={current} alt="" className="h-full w-full object-cover" style={{ filter: `brightness(${1 - dim / 100}) blur(${blur / 3}px)` }} /> : <div className="grid h-full place-items-center text-xs text-muted">No image</div>}
      </div>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <label className="btn-primary cursor-pointer">
            Upload image
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              start(async () => { try { done(await saveBackground({ kind: "upload", data: await resize(f), dim })); } catch (err) { setMsg((err as Error).message); } });
            }} />
          </label>
          <button className="btn-ghost" disabled={pending} onClick={() => start(async () => done(await saveBackground({ kind: "default", dim })))}>Default image</button>
          <button className="btn-ghost" disabled={pending} onClick={() => start(async () => done(await saveBackground({ kind: "none", dim })))}>No image</button>
        </div>
        <div className="flex gap-2">
          <input className="input" placeholder="…or paste an image link (https://)" value={url} onChange={(e) => setUrl(e.target.value)} />
          <button className="btn-ghost" disabled={pending || !url} onClick={() => start(async () => done(await saveBackground({ kind: "url", url, dim })))}>Use link</button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Darken: {dim}%</label>
            <input type="range" min={0} max={90} value={dim} onChange={(e) => setDim(Number(e.target.value))} onPointerUp={() => start(async () => { await saveDim(dim, blur); router.refresh(); })} className="w-full accent-[#d6ff41]" />
          </div>
          <div>
            <label className="label">Blur: {blur}px</label>
            <input type="range" min={0} max={20} value={blur} onChange={(e) => setBlur(Number(e.target.value))} onPointerUp={() => start(async () => { await saveDim(dim, blur); router.refresh(); })} className="w-full accent-[#d6ff41]" />
          </div>
        </div>
        <div className="h-4 text-xs text-muted">{pending ? "Saving…" : msg}</div>
      </div>
    </div>
  );
}
