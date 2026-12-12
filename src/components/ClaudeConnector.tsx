"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Unplug } from "lucide-react";
import { disconnectClaudeAction } from "@/app/actions";

export default function ClaudeConnector({ url, connections }: { url: string; connections: { name: string | null; created_at: string }[] }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input className="input flex-1 font-mono text-sm" readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
        <button className="btn-primary" onClick={async () => { try { await navigator.clipboard.writeText(url); } catch { /* blocked */ } setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
          {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-sub">
        <li>In Claude: Settings → Connectors → Add custom connector.</li>
        <li>Name it Argus, paste the link above, click Add, then Connect.</li>
        <li>Argus asks for your admin password once. Do this on each Claude account.</li>
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>{connections.length ? `${connections.length} Claude ${connections.length === 1 ? "connection" : "connections"} signed in. Last sign-in ${new Date(connections[0].created_at).toLocaleString()}.` : "No Claude connection yet."}</span>
        {connections.length > 0 && (
          <button className="btn-ghost" disabled={pending} onClick={() => { if (window.confirm("Sign Claude out of Argus everywhere? You can connect again any time.")) start(async () => { await disconnectClaudeAction(); router.refresh(); }); }}>
            <Unplug size={14} /> Disconnect Claude
          </button>
        )}
      </div>
    </div>
  );
}
