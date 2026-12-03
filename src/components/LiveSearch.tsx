"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, Search } from "lucide-react";
import { liveSearch, pollSearch } from "@/app/actions";

export default function LiveSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [country, setCountry] = useState("US");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await liveSearch(q, country);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); setBusy(false); return; }
    const runId = (r.data as { runId?: string })?.runId;
    if (!runId) { setMsg({ ok: true, text: r.message || "Done" }); setBusy(false); router.push(`/ads?scope=search&q=${encodeURIComponent(q)}`); router.refresh(); return; }
    setMsg({ ok: true, text: "Scraping the Ad Library. This takes 1 to 3 minutes…" });
    for (let i = 0; i < 80; i++) {
      await new Promise((res) => setTimeout(res, 5000));
      const p = await pollSearch(runId);
      if (!p.ok) { setMsg({ ok: false, text: p.error }); break; }
      if ((p.data as { status: string }).status === "done") {
        setMsg({ ok: true, text: p.message || "Done" });
        router.push(`/ads?scope=search&q=${encodeURIComponent(q)}`);
        router.refresh();
        break;
      }
    }
    setBusy(false);
  }

  return (
    <form onSubmit={go} className="card flex flex-col gap-3 p-4 md:flex-row md:items-end">
      <div className="flex-1">
        <label className="label">Search the whole Meta Ad Library</label>
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="input pl-9" placeholder='e.g. "freezer meal prep", "kids snacks", "lunch box"' value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      <div className="md:w-40">
        <label className="label">Country</label>
        <select className="input" value={country} onChange={(e) => setCountry(e.target.value)}>
          <option value="US">United States</option>
          <option value="GB">United Kingdom</option>
          <option value="EU">All EU</option>
          <option value="FR">France</option>
          <option value="DE">Germany</option>
          <option value="CA">Canada</option>
          <option value="AU">Australia</option>
        </select>
      </div>
      <button className="btn-primary md:w-32" disabled={busy}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />} Search</button>
      {msg && <div className={`text-xs md:basis-full ${msg.ok ? "text-muted" : "text-rose-600"}`}>{msg.text}</div>}
    </form>
  );
}
