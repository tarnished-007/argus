import type { Ad } from "./types";

export function daysRunning(ad: Pick<Ad, "start_date" | "end_date" | "is_active">): number {
  if (!ad.start_date) return 0;
  const start = new Date(ad.start_date).getTime();
  const end = ad.is_active || !ad.end_date ? Date.now() : new Date(ad.end_date).getTime();
  return Math.max(0, Math.round((end - start) / 86400000));
}

/**
 * Winning score (0-100). An advertiser only keeps paying for an ad that sells,
 * so time alive is the strongest public signal. Many versions = they are scaling it.
 */
export function winningScore(ad: Pick<Ad, "start_date" | "end_date" | "is_active" | "versions" | "eu_reach">): number {
  const days = daysRunning(ad);
  const d = (Math.min(days, 60) / 60) * 45;
  const v = Math.min(Math.log2((ad.versions || 1) + 0) / Math.log2(20), 1) * 30;
  const a = ad.is_active ? 15 : 0;
  const r = ad.eu_reach ? Math.min(Math.log10(Math.max(ad.eu_reach, 1)) / 6, 1) * 10 : days > 30 ? 5 : 0;
  return Math.round(d + v + a + r);
}

export type Status = "Winner" | "Scaling" | "Testing" | "Steady" | "Ended";

export function adStatus(ad: Pick<Ad, "start_date" | "end_date" | "is_active" | "versions">): Status {
  const days = daysRunning(ad);
  if (!ad.is_active) return "Ended";
  if (days >= 60 || (days >= 30 && (ad.versions || 1) >= 2)) return "Winner";
  if (days < 21 && (ad.versions || 1) >= 5) return "Scaling";
  if (days < 14) return "Testing";
  return "Steady";
}

export const STATUS_STYLE: Record<Status, string> = {
  Winner: "bg-emerald-400/15 text-emerald-300 border-emerald-400/30",
  Scaling: "bg-amber-400/15 text-amber-300 border-amber-400/30",
  Testing: "bg-sky-400/15 text-sky-300 border-sky-400/30",
  Steady: "bg-white/10 text-white/70 border-white/15",
  Ended: "bg-rose-400/10 text-rose-300 border-rose-400/30",
};
