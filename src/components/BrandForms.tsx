"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { addBrand, deleteBrand, pollBrand, refreshBrand } from "@/app/actions";

export function AddBrand() {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      ref={ref}
      action={(fd) => start(async () => {
        const r = await addBrand(fd);
        if (!r.ok) setErr(r.error);
        else { setErr(""); ref.current?.reset(); router.refresh(); }
      })}
      className="card grid gap-3 p-5 md:grid-cols-6"
    >
      <div className="md:col-span-2"><label className="label">Brand name *</label><input name="name" required className="input" placeholder="Souper Cubes" /></div>
      <div className="md:col-span-2"><label className="label">Facebook Page ID(s)</label><input name="page_ids" className="input" placeholder="123456789, 987654321" /></div>
      <div className="md:col-span-2"><label className="label">Website (for Store Spy)</label><input name="domain" className="input" placeholder="soupercubes.com" /></div>
      <div className="md:col-span-2"><label className="label">Search words (if no Page ID)</label><input name="search_terms" className="input" placeholder="souper cubes" /></div>
      <div><label className="label">Countries</label><input name="countries" defaultValue="US" className="input" placeholder="US,GB,EU" /></div>
      <div><label className="label">Category</label><input name="category" className="input" placeholder="Freezer trays" /></div>
      <label className="flex items-center gap-2 text-sm md:col-span-4"><input type="checkbox" name="is_own" /> This is our own brand</label>
      <button className="btn-primary md:col-span-2" disabled={pending}>{pending ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Add competitor</button>
      {err && <p className="text-xs text-rose-400 md:col-span-6">{err}</p>}
    </form>
  );
}

export function RefreshBrand({ id, pending: initiallyPending }: { id: string; pending: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy">(initiallyPending ? "busy" : "idle");
  const [msg, setMsg] = useState("");
  const polling = useRef(false);

  async function poll() {
    if (polling.current) return;
    polling.current = true;
    for (let i = 0; i < 80; i++) {
      await new Promise((r) => setTimeout(r, 6000));
      const p = await pollBrand(id);
      if (!p.ok) { setMsg(p.error); break; }
      if (p.data === "done") { setMsg(p.message || "Done"); router.refresh(); break; }
    }
    polling.current = false;
    setState("idle");
  }

  useEffect(() => { if (initiallyPending) poll(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function go() {
    setState("busy");
    setMsg("");
    const r = await refreshBrand(id);
    if (!r.ok) { setMsg(r.error); setState("idle"); return; }
    setMsg(r.message || "");
    router.refresh();
    if (r.data === "pending") poll();
    else setState("idle");
  }
  return (
    <div className="flex flex-col items-end gap-1">
      <button onClick={go} disabled={state === "busy"} className="btn-ghost">
        {state === "busy" ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} {state === "busy" ? "Refreshing" : "Refresh"}
      </button>
      {msg && <span className="max-w-64 text-right text-[11px] text-muted">{msg}</span>}
    </div>
  );
}

export function DeleteBrand({ id }: { id: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  return confirm ? (
    <button className="btn border border-rose-400/30 bg-rose-400/10 text-rose-300" onClick={async () => { await deleteBrand(id); router.refresh(); }}>Remove?</button>
  ) : (
    <button className="btn-ghost text-muted" onClick={() => setConfirm(true)} title="Remove"><Trash2 size={15} /></button>
  );
}
