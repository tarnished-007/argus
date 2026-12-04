"use client";
import { useState, useTransition } from "react";
import { updateSaved } from "@/app/actions";
import { useIsAdmin } from "./RoleProvider";

export default function SavedNotes({ adId, board, notes, boards }: { adId: string; board: string; notes: string; boards: string[] }) {
  const [b, setB] = useState(board);
  const [n, setN] = useState(notes);
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(false);
  const admin = useIsAdmin();
  const save = () => start(async () => { await updateSaved(adId, b, n); setSaved(true); setTimeout(() => setSaved(false), 1500); });
  if (!admin) return b || n ? <div className="space-y-1 border-t border-line p-3 text-xs"><div className="text-muted">{b}</div>{n && <p className="whitespace-pre-line">{n}</p>}</div> : null;
  return (
    <div className="space-y-2 border-t border-line p-3">
      <input list="boards" className="input py-1.5 text-xs" value={b} onChange={(e) => setB(e.target.value)} onBlur={save} placeholder="Board" />
      <datalist id="boards">{boards.map((x) => <option key={x} value={x} />)}</datalist>
      <textarea className="input min-h-16 py-1.5 text-xs" value={n} onChange={(e) => setN(e.target.value)} onBlur={save} placeholder="Notes: what to steal from this ad" />
      <div className="h-3 text-[11px] text-muted">{pending ? "Saving…" : saved ? "Saved" : ""}</div>
    </div>
  );
}
