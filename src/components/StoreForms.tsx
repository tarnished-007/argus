"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { addStore, removeStore } from "@/app/actions";

export function AddStore() {
  const router = useRouter();
  const [domain, setDomain] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const r = await addStore(domain);
        setMsg(r.ok ? { ok: true, t: r.message || "Loaded" } : { ok: false, t: r.error });
        setBusy(false);
        if (r.ok) { setDomain(""); router.push(`/stores?store=${r.data}`); router.refresh(); }
      }}
      className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-end"
    >
      <div className="flex-1"><label className="label">Competitor website (Shopify stores)</label><input className="input" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="soupercubes.com" /></div>
      <button className="btn-primary" disabled={busy || !domain}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Spy on store</button>
      {msg && <p className={`text-xs sm:basis-full ${msg.ok ? "text-muted" : "text-rose-400"}`}>{msg.t}</p>}
    </form>
  );
}

export function StoreActions({ domain }: { domain: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div className="flex items-center gap-2">
      {err && <span className="text-xs text-rose-400">{err}</span>}
      <button className="btn-ghost" disabled={busy} onClick={async () => { setBusy(true); const r = await addStore(domain); if (!r.ok) setErr(r.error); setBusy(false); router.refresh(); }}>
        {busy ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Refresh
      </button>
      <button className="btn-ghost text-muted" onClick={async () => { await removeStore(domain); router.push("/stores"); router.refresh(); }} title="Remove"><Trash2 size={15} /></button>
    </div>
  );
}
