"use client";
import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { extendMetaToken, saveProfile } from "@/app/actions";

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
