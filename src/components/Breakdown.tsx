"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ClipboardCopy, ExternalLink, Loader2, Sparkles } from "lucide-react";
import { saveAnalysis } from "@/app/actions";
import type { Breakdown as B } from "@/lib/types";

// Older breakdowns were stored as JSON; new ones are whatever Claude replied, pasted back as text.
function asText(raw: string | null): string {
  if (!raw) return "";
  try {
    const d = JSON.parse(raw) as B;
    return [
      `Hook: ${d.hook}`, `Hook type: ${d.hook_type}`, `First frame: ${d.first_frame}`, `Angle: ${d.angle}`, `Format: ${d.format}`,
      `Creator type: ${d.creator_type}`, `Audience: ${d.audience}`, `Awareness level: ${d.awareness_level}`, `Emotional driver: ${d.emotional_driver}`,
      `Offer: ${d.offer}`, `CTA: ${d.cta}`, `Structure:\n${d.structure.map((s, i) => `${i + 1}. ${s}`).join("\n")}`, `Why it works: ${d.why_it_works}`,
      `Watch-outs: ${d.watch_outs}`, `How we could use it: ${d.adaptation_for_our_brand}`, `Hook ideas for us:\n${d.hook_ideas_for_our_brand.map((h) => `- ${h}`).join("\n")}`,
    ].join("\n");
  } catch {
    return raw;
  }
}

export function CopyPrompt({ prompt, label = "Copy prompt for Claude", className = "btn-brand" }: { prompt: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try { await navigator.clipboard.writeText(prompt); } catch { /* clipboard blocked */ }
        setDone(true);
        setTimeout(() => setDone(false), 1800);
      }}
    >
      {done ? <Check size={16} /> : <ClipboardCopy size={16} />} {done ? "Copied, paste it in Claude" : label}
    </button>
  );
}

export const OpenClaude = () => (
  <a href="https://claude.ai/new" target="_blank" rel="noreferrer" className="btn-ghost"><ExternalLink size={15} /> Open Claude</a>
);

export default function Breakdown({ adId, initial, prompt, canEdit }: { adId: string; initial: string | null; prompt: string; canEdit: boolean }) {
  const router = useRouter();
  const saved = asText(initial);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function save() {
    setBusy(true); setErr("");
    const r = await saveAnalysis(adId, text);
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    setEditing(false);
    router.refresh();
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold"><Sparkles size={15} className="text-lime" /> Creative breakdown</div>
        {saved && canEdit && !editing && <button onClick={() => { setText(saved); setEditing(true); }} className="text-xs text-muted hover:text-fg">Edit</button>}
      </div>
      <div className="space-y-4 p-5">
        {saved && !editing ? (
          <div className="whitespace-pre-line text-sm leading-relaxed">{saved}</div>
        ) : (
          <p className="sub">Copy the prompt and paste it into your Claude app (add a screenshot of the ad for a better read).{canEdit && <> Then paste Claude&apos;s answer here to keep it with the ad and in your swipe file.</>}</p>
        )}
        <div className="flex flex-wrap gap-2">
          <CopyPrompt prompt={prompt} className={saved && !editing ? "btn-ghost" : "btn-brand"} />
          <OpenClaude />
          {canEdit && !saved && !editing && <button className="btn-ghost" onClick={() => setEditing(true)}>Paste Claude&apos;s answer</button>}
        </div>
        {editing && canEdit && (
          <div className="space-y-2">
            <textarea className="input min-h-56 font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste Claude's breakdown here" autoFocus />
            <div className="flex justify-end gap-2">
              <button className="btn-ghost" onClick={() => { setEditing(false); setText(saved); }}>Cancel</button>
              <button className="btn-primary" disabled={busy} onClick={save}>{busy && <Loader2 size={16} className="animate-spin" />} Save breakdown</button>
            </div>
          </div>
        )}
        {err && <p className="text-xs text-rose-400">{err}</p>}
      </div>
    </div>
  );
}
