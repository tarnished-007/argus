import { all, nowIso, one, run, uid } from "./db";

/**
 * Several free Apify accounts. Each run uses the first account (in the order set in Settings)
 * that still has credit this month; when Apify says an account is out of credit, Argus marks it
 * empty until its monthly reset and moves on to the next one.
 * The key from Vercel (APIFY_TOKEN) shows up as the first account, id "env".
 */

const API = process.env.APIFY_API_BASE || "https://api.apify.com/v2"; // override only for local tests
const RECHECK_MS = 30 * 60 * 1000; // re-read an account's credit at most every 30 minutes
const MIN_LEFT_USD = 0.05; // below this an account counts as empty

export type ApifyKey = {
  id: string;
  label: string | null;
  token: string | null;
  username: string | null;
  position: number;
  used_usd: number | null;
  max_usd: number | null;
  cycle_end: string | null;
  checked_at: string | null;
  empty_until: string | null;
  last_error: string | null;
  last_used_at: string | null;
  created_at: string | null;
};

export type KeyState = "ready" | "empty" | "invalid" | "unchecked";
export type KeyView = Omit<ApifyKey, "token"> & { hint: string; state: KeyState; left: number | null; fromEnv: boolean };

const tokenOf = (k: Pick<ApifyKey, "id" | "token">) => (k.id === "env" ? process.env.APIFY_TOKEN || null : k.token);
const hint = (t: string | null) => (t ? `…${t.slice(-4)}` : "");

async function syncEnvKey() {
  if (process.env.APIFY_TOKEN) {
    await run(`INSERT INTO apify_keys(id, label, token, position, created_at) VALUES('env', 'Vercel key', NULL, -1, ?) ON CONFLICT(id) DO NOTHING`, [nowIso()]);
  } else {
    await run(`DELETE FROM apify_keys WHERE id = 'env'`);
  }
}

export async function listKeys(): Promise<ApifyKey[]> {
  await syncEnvKey();
  return all<ApifyKey>(`SELECT * FROM apify_keys ORDER BY position ASC, created_at ASC`);
}

export function keyState(k: ApifyKey, now = new Date().toISOString()): KeyState {
  if (!tokenOf(k) || k.last_error === "invalid") return "invalid";
  if (k.empty_until && k.empty_until > now) return "empty";
  if (!k.checked_at) return "unchecked";
  return "ready";
}

export function toView(k: ApifyKey): KeyView {
  const { token: _t, ...rest } = k;
  void _t;
  const left = k.max_usd !== null && k.used_usd !== null ? Math.round(Math.max(0, k.max_usd - k.used_usd) * 100) / 100 : null;
  return { ...rest, hint: hint(tokenOf(k)), state: keyState(k), left, fromEnv: k.id === "env" };
}

async function apifyGet(path: string, token: string) {
  const res = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
  const json = (await res.json().catch(() => ({}))) as { data?: Record<string, unknown>; error?: { message?: string; type?: string } };
  return { res, json };
}

type Usage = { used: number; max: number; cycleEnd: string | null };

async function readUsage(token: string): Promise<Usage | { error: string; status: number }> {
  const { res, json } = await apifyGet("/users/me/limits", token);
  if (!res.ok) return { error: json.error?.message || res.statusText, status: res.status };
  const d = (json.data || {}) as { monthlyUsageCycle?: { endAt?: string }; limits?: { maxMonthlyUsageUsd?: number }; current?: { monthlyUsageUsd?: number } };
  return { used: Number(d.current?.monthlyUsageUsd ?? 0), max: Number(d.limits?.maxMonthlyUsageUsd ?? 5), cycleEnd: d.monthlyUsageCycle?.endAt ?? null };
}

/** Ask Apify how much credit this account has left and store it. */
export async function checkKey(id: string): Promise<ApifyKey | null> {
  const k = await one<ApifyKey>(`SELECT * FROM apify_keys WHERE id = ?`, [id]);
  if (!k) return null;
  const token = tokenOf(k);
  if (!token) return k;
  const u = await readUsage(token).catch((e: Error) => ({ error: e.message, status: 0 }));
  const now = nowIso();
  if ("error" in u) {
    if (u.status === 401 || u.status === 403) await run(`UPDATE apify_keys SET last_error = 'invalid', checked_at = ? WHERE id = ?`, [now, id]);
    else await run(`UPDATE apify_keys SET checked_at = ? WHERE id = ?`, [now, id]); // network hiccup: try again later
  } else {
    const empty = u.max - u.used < MIN_LEFT_USD;
    // Apify refused a run earlier this cycle: keep the account parked until that pause ends, even if a few cents still show.
    const keepParked = k.empty_until && k.empty_until > now && k.cycle_end === u.cycleEnd;
    const until = empty ? u.cycleEnd || new Date(Date.now() + 86400000).toISOString() : keepParked ? k.empty_until : null;
    await run(`UPDATE apify_keys SET used_usd = ?, max_usd = ?, cycle_end = ?, checked_at = ?, last_error = NULL, empty_until = ? WHERE id = ?`, [
      u.used, u.max, u.cycleEnd, now, until, id,
    ]);
  }
  return one<ApifyKey>(`SELECT * FROM apify_keys WHERE id = ?`, [id]);
}

export async function checkAllKeys() {
  const keys = await listKeys();
  await Promise.all(keys.map((k) => checkKey(k.id)));
  return listKeys();
}

/** Accounts that can take a run right now, best first. Re-reads credit when it is older than 30 minutes. */
export async function usableKeys(): Promise<ApifyKey[]> {
  const keys = await listKeys();
  const now = Date.now();
  const stale = keys.filter((k) => tokenOf(k) && (!k.checked_at || now - new Date(k.checked_at).getTime() > RECHECK_MS || (k.empty_until && new Date(k.empty_until).getTime() <= now)));
  const fresh = new Map((await Promise.all(stale.map((k) => checkKey(k.id)))).filter((k): k is ApifyKey => !!k).map((k) => [k.id, k]));
  return keys.map((k) => fresh.get(k.id) || k).filter((k) => ["ready", "unchecked"].includes(keyState(k)));
}

export function tokenFor(k: ApifyKey) {
  const t = tokenOf(k);
  if (!t) throw new Error("This Apify account has no key");
  return t;
}

export async function keyById(id: string): Promise<ApifyKey | null> {
  await syncEnvKey();
  return one<ApifyKey>(`SELECT * FROM apify_keys WHERE id = ?`, [id]);
}

export async function markUsed(id: string) {
  await run(`UPDATE apify_keys SET last_used_at = ? WHERE id = ?`, [nowIso(), id]);
}

export async function markInvalid(id: string) {
  await run(`UPDATE apify_keys SET last_error = 'invalid', checked_at = ? WHERE id = ?`, [nowIso(), id]);
}

/** Apify refused a run for lack of credit: park this account until its monthly reset. */
export async function markEmpty(id: string) {
  const k = await checkKey(id);
  const left = k?.max_usd != null && k.used_usd != null ? k.max_usd - k.used_usd : 0;
  // If Apify still shows real credit left, the refusal was probably about something else: only park it for an hour.
  const until = left > 0.5 ? new Date(Date.now() + 3600000).toISOString() : k?.cycle_end && k.cycle_end > nowIso() ? k.cycle_end : new Date(Date.now() + 86400000).toISOString();
  await run(`UPDATE apify_keys SET empty_until = ? WHERE id = ?`, [until, id]);
}

/** Does this Apify error mean "this account is out of credit"? */
export function isCreditError(status: number, message: string, type?: string) {
  const text = `${type || ""} ${message || ""}`;
  if (status === 402) return true;
  return /monthly usage|usage limit|hard limit|not enough|insufficient|exceeded your|credit|upgrade your (plan|subscription)/i.test(text);
}

/** Plain-English reason why no account could take a run. */
export async function noKeyMessage(): Promise<string> {
  const keys = await listKeys();
  if (!keys.length) return "No Apify account connected yet. Add a key in Settings.";
  const states = keys.map((k) => ({ k, s: keyState(k) }));
  const resets = states.filter((x) => x.s === "empty" && x.k.empty_until).map((x) => x.k.empty_until!).sort();
  if (resets.length) {
    const d = new Date(resets[0]).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    return `Every Apify account is out of credit this month. The first one resets on ${d}. Add another key in Settings to keep going.`;
  }
  return "None of the Apify keys work. Check them in Settings.";
}

export async function addKey(token: string, label: string): Promise<KeyView> {
  const t = token.trim();
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(t)) throw new Error("That doesn't look like an Apify API token");
  const existing = await all<ApifyKey>(`SELECT * FROM apify_keys`);
  if (existing.some((k) => tokenOf(k) === t)) throw new Error("This key is already in the list");
  const me = await apifyGet("/users/me", t);
  if (!me.res.ok) throw new Error(me.res.status === 401 ? "Apify says this key is not valid" : `Apify: ${me.json.error?.message || me.res.statusText}`);
  const username = String((me.json.data as { username?: string })?.username || "");
  const pos = (await one<{ p: number }>(`SELECT COALESCE(MAX(position), 0) + 1 p FROM apify_keys`))?.p ?? 1;
  const id = uid();
  await run(`INSERT INTO apify_keys(id, label, token, username, position, created_at) VALUES(?,?,?,?,?,?)`, [id, label.trim() || username || "Apify account", t, username || null, pos, nowIso()]);
  const k = await checkKey(id);
  return toView(k!);
}

export async function removeKey(id: string) {
  if (id === "env") throw new Error("This key comes from Vercel (APIFY_TOKEN). Remove it there.");
  await run(`DELETE FROM apify_keys WHERE id = ?`, [id]);
}

/** Move an account one place up or down in the order Argus tries them. */
export async function moveKey(id: string, dir: -1 | 1) {
  const keys = await listKeys();
  const i = keys.findIndex((k) => k.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= keys.length) return;
  [keys[i], keys[j]] = [keys[j], keys[i]];
  for (let n = 0; n < keys.length; n++) await run(`UPDATE apify_keys SET position = ? WHERE id = ?`, [n, keys[n].id]);
}

export async function renameKey(id: string, label: string) {
  await run(`UPDATE apify_keys SET label = ? WHERE id = ?`, [label.trim().slice(0, 60) || "Apify account", id]);
}
