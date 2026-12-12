"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Loader2, RefreshCw, Trash2 } from "lucide-react";
import clsx from "clsx";
import { addApifyKeyAction, checkApifyKeysAction, moveApifyKeyAction, removeApifyKeyAction, renameApifyKeyAction } from "@/app/actions";
import type { KeyView } from "@/lib/apifyKeys";

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");

function StateChip({ k, inUse }: { k: KeyView; inUse: boolean }) {
  if (k.state === "invalid") return <span className="chip border-rose-400/30 bg-rose-400/10 text-rose-300">Key not working</span>;
  if (k.state === "empty") return <span className="chip border-white/15 bg-white/10 text-white/70">Out of credit until {day(k.empty_until)}</span>;
  if (inUse) return <span className="chip border-lime bg-lime text-lime-ink">In use</span>;
  if (k.state === "unchecked") return <span className="chip border-white/15 bg-white/10 text-white/70">Not checked yet</span>;
  return <span className="chip border-emerald-400/30 bg-emerald-400/15 text-emerald-300">Ready</span>;
}

export default function ApifyKeys({ keys }: { keys: KeyView[] }) {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [label, setLabel] = useState("");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");

  const act = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? r.message || "" : r.error || "Failed");
      if (r.ok) after?.();
      router.refresh();
    });

  const inUseId = keys.find((k) => k.state === "ready" || k.state === "unchecked")?.id;
  const totalLeft = keys.filter((k) => k.state !== "invalid").reduce((s, k) => s + (k.state === "empty" ? 0 : k.left ?? 0), 0);
  const allEmpty = keys.length > 0 && !inUseId;

  return (
    <div className="space-y-4">
      {allEmpty && (
        <div className="rounded-2xl border border-orange-400/30 bg-orange-400/10 px-4 py-3 text-sm text-orange-200">
          Every Apify account is out of credit. Competitor refreshes and live searches pause until one resets, or until you add another key.
        </div>
      )}

      {keys.length > 0 && (
        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
          {keys.map((k, i) => {
            const pct = k.max_usd && k.left !== null ? Math.round((k.left / k.max_usd) * 100) : null;
            return (
              <div key={k.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="flex flex-col gap-0.5">
                  <button className="text-muted hover:text-fg disabled:opacity-30" disabled={pending || i === 0} onClick={() => act(() => moveApifyKeyAction(k.id, -1))} aria-label="Move up"><ArrowUp size={14} /></button>
                  <button className="text-muted hover:text-fg disabled:opacity-30" disabled={pending || i === keys.length - 1} onClick={() => act(() => moveApifyKeyAction(k.id, 1))} aria-label="Move down"><ArrowDown size={14} /></button>
                </div>
                <div className="min-w-48 flex-1">
                  {editing === k.id ? (
                    <div className="flex gap-2">
                      <input className="input h-8 py-1 text-sm" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
                      <button className="btn-ghost h-8 py-1" disabled={pending} onClick={() => act(() => renameApifyKeyAction(k.id, name), () => setEditing(null))}>Save</button>
                    </div>
                  ) : (
                    <button className="text-left font-semibold hover:underline" title="Rename" onClick={() => { setEditing(k.id); setName(k.label || ""); }}>
                      {k.label || "Apify account"}
                    </button>
                  )}
                  <div className="text-xs text-muted">
                    {[k.username && `@${k.username}`, k.hint, k.fromEnv && "from Vercel", k.cycle_end && `resets ${day(k.cycle_end)}`].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <div className="w-44">
                  {k.left !== null && k.max_usd !== null ? (
                    <>
                      <div className="text-xs"><b className="tabular-nums text-fg">${k.left.toFixed(2)}</b> <span className="text-muted">of ${k.max_usd.toFixed(2)} left</span></div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div className={clsx("h-full rounded-full", (pct ?? 0) > 20 ? "bg-lime" : "bg-orange-400")} style={{ width: `${pct ?? 0}%` }} />
                      </div>
                    </>
                  ) : <span className="text-xs text-muted">Credit unknown</span>}
                </div>
                <StateChip k={k} inUse={k.id === inUseId} />
                {!k.fromEnv && (
                  <button className="text-muted hover:text-rose-300" disabled={pending} onClick={() => { if (window.confirm(`Remove ${k.label || "this account"} from Argus?`)) act(() => removeApifyKeyAction(k.id)); }} aria-label="Remove">
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-64 flex-1">
          <label className="label">Apify API token</label>
          <input className="input" type="password" autoComplete="off" spellCheck={false} placeholder="apify_api_…" value={token} onChange={(e) => setToken(e.target.value)} />
        </div>
        <div className="w-48">
          <label className="label">Name (optional)</label>
          <input className="input" placeholder="e.g. Gmail 2" value={label} onChange={(e) => setLabel(e.target.value)} />
        </div>
        <button className="btn-primary" disabled={pending || !token.trim()} onClick={() => act(() => addApifyKeyAction(token, label), () => { setToken(""); setLabel(""); })}>
          {pending && <Loader2 size={14} className="animate-spin" />} Add account
        </button>
        {keys.length > 0 && (
          <button className="btn-ghost" disabled={pending} onClick={() => act(() => checkApifyKeysAction())}>
            <RefreshCw size={14} className={pending ? "animate-spin" : ""} /> Check credit
          </button>
        )}
      </div>
      <div className="flex flex-wrap justify-between gap-2 text-xs text-muted">
        <span>{msg || "Find the token in Apify: Settings → API & Integrations. Argus tries the accounts from top to bottom."}</span>
        {keys.length > 0 && <span>About <b className="text-fg">${totalLeft.toFixed(2)}</b> left across all accounts ≈ {Math.floor((totalLeft / 0.75) * 1000).toLocaleString("en-US")} ads</span>}
      </div>
    </div>
  );
}
