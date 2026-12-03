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
  Winner: "bg-emerald-100 text-emerald-800 border-emerald-200",
  Scaling: "bg-amber-100 text-amber-800 border-amber-200",
  Testing: "bg-sky-100 text-sky-800 border-sky-200",
  Steady: "bg-zinc-100 text-zinc-700 border-zinc-200",
  Ended: "bg-rose-50 text-rose-700 border-rose-200",
};
