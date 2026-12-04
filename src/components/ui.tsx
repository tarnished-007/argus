import clsx from "clsx";
import Link from "next/link";
import { adStatus, daysRunning, STATUS_STYLE } from "@/lib/score";
import type { Ad } from "@/lib/types";

export function PageHeader({ title, accent, sub, children }: { title: string; accent?: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="h1">{title}{accent && <> <span className="text-lime">{accent}</span></>}</h1>
        {sub && <p className="sub mt-1 max-w-2xl">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, accent }: { label: string; value: React.ReactNode; hint?: string; accent?: boolean }) {
  return (
    <div className={clsx("card p-4", accent && "accent-lime")}>
      <div className={clsx("text-xs font-medium", accent ? "text-lime-ink/75" : "text-muted")}>{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{value}</div>
      {hint && <div className={clsx("mt-1 text-xs", accent ? "text-lime-ink/70 font-medium" : "text-muted")}>{hint}</div>}
    </div>
  );
}

export function StatusBadge({ ad }: { ad: Pick<Ad, "start_date" | "end_date" | "is_active" | "versions"> }) {
  const s = adStatus(ad);
  return <span className={clsx("chip", STATUS_STYLE[s])}>{s}</span>;
}

export function ScoreRing({ score, size = 40 }: { score: number; size?: number }) {
  const r = size / 2 - 3.5;
  const c = 2 * Math.PI * r;
  const color = score >= 70 ? "#d6ff41" : score >= 45 ? "#ff9a3d" : "#6b6b66";
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }} title="Winning score: days running, versions, still active, reach">
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.12)" strokeWidth={3.5} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={3.5} fill="none" strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} strokeLinecap="round" />
      </svg>
      <span className="absolute text-[11px] font-semibold tabular-nums">{score}</span>
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: React.ReactNode; action?: { href: string; label: string } }) {
  return (
    <div className="card grid place-items-center px-6 py-14 text-center">
      <div className="max-w-md">
        <div className="text-base font-semibold">{title}</div>
        {children && <div className="sub mt-2">{children}</div>}
        {action && <Link href={action.href} className="btn-primary mt-5">{action.label}</Link>}
      </div>
    </div>
  );
}

export function fmtDate(iso: string | null | undefined) {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function fmtNum(n: number | null | undefined) {
  if (n === null || n === undefined) return "-";
  return n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n);
}

export function AdMeta({ ad }: { ad: Ad }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
      <span><b className="font-semibold text-fg tabular-nums">{daysRunning(ad)}</b> days</span>
      <span><b className="font-semibold text-fg tabular-nums">{ad.versions}</b> versions</span>
      {ad.eu_reach ? <span><b className="font-semibold text-fg">{fmtNum(ad.eu_reach)}</b> EU reach</span> : null}
    </div>
  );
}
