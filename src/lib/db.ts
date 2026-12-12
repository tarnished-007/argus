import { createClient, type Client, type InValue } from "@libsql/client";

let client: Client | null = null;
let ready: Promise<void> | null = null;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS brands (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    page_ids TEXT DEFAULT '',
    search_terms TEXT DEFAULT '',
    domain TEXT DEFAULT '',
    countries TEXT DEFAULT 'US',
    category TEXT DEFAULT '',
    is_own INTEGER DEFAULT 0,
    created_at TEXT,
    last_synced_at TEXT,
    pending_run TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS ads (
    id TEXT PRIMARY KEY,
    brand_id TEXT,
    page_id TEXT,
    page_name TEXT,
    source TEXT,
    countries TEXT,
    start_date TEXT,
    end_date TEXT,
    is_active INTEGER DEFAULT 1,
    versions INTEGER DEFAULT 1,
    eu_reach INTEGER,
    platforms TEXT,
    body TEXT,
    title TEXT,
    link_url TEXT,
    cta TEXT,
    format TEXT,
    media_url TEXT,
    thumb_url TEXT,
    landing_type TEXT,
    score INTEGER DEFAULT 0,
    first_seen TEXT,
    last_seen TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS ads_brand ON ads(brand_id)`,
  `CREATE INDEX IF NOT EXISTS ads_score ON ads(score DESC)`,
  `CREATE TABLE IF NOT EXISTS saved (
    ad_id TEXT PRIMARY KEY,
    board TEXT DEFAULT 'Inspiration',
    notes TEXT DEFAULT '',
    saved_at TEXT,
    analysis TEXT,
    analyzed_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS store_products (
    id TEXT PRIMARY KEY,
    domain TEXT,
    product_id TEXT,
    title TEXT,
    handle TEXT,
    product_type TEXT,
    vendor TEXT,
    tags TEXT,
    price_min REAL,
    price_max REAL,
    compare_at REAL,
    variants INTEGER,
    available INTEGER,
    image TEXT,
    created_at TEXT,
    published_at TEXT,
    updated_at TEXT,
    first_seen TEXT,
    last_seen TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS sp_domain ON store_products(domain)`,
  `CREATE TABLE IF NOT EXISTS price_history (
    product_key TEXT,
    price REAL,
    compare_at REAL,
    seen_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS stores (
    domain TEXT PRIMARY KEY,
    name TEXT,
    currency TEXT,
    last_synced_at TEXT,
    error TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`,
  `CREATE TABLE IF NOT EXISTS generations (
    id TEXT PRIMARY KEY,
    kind TEXT,
    input TEXT,
    output TEXT,
    created_at TEXT
  )`,
  // Several free Apify accounts; Argus uses the first one that still has credit.
  `CREATE TABLE IF NOT EXISTS apify_keys (
    id TEXT PRIMARY KEY,
    label TEXT,
    token TEXT,
    username TEXT,
    position INTEGER DEFAULT 0,
    used_usd REAL,
    max_usd REAL,
    cycle_end TEXT,
    checked_at TEXT,
    empty_until TEXT,
    last_error TEXT,
    last_used_at TEXT,
    created_at TEXT
  )`,
  // Client visits for the bell (one row per visit, a new one after 3 quiet hours).
  `CREATE TABLE IF NOT EXISTS visits (
    id TEXT PRIMARY KEY,
    started_at TEXT,
    last_at TEXT,
    pages TEXT DEFAULT '[]',
    device TEXT,
    place TEXT,
    seen INTEGER DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS visits_last ON visits(last_at DESC)`,
  // Claude connector sign-in (OAuth). Codes and tokens are stored as SHA-256 hashes only.
  `CREATE TABLE IF NOT EXISTS oauth_clients (
    client_id TEXT PRIMARY KEY,
    name TEXT,
    redirect_uris TEXT,
    created_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS oauth_codes (
    code_hash TEXT PRIMARY KEY,
    client_id TEXT,
    redirect_uri TEXT,
    challenge TEXT,
    resource TEXT,
    expires_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS oauth_tokens (
    token_hash TEXT PRIMARY KEY,
    kind TEXT,
    client_id TEXT,
    grant_id TEXT,
    expires_at TEXT,
    created_at TEXT
  )`,
];

export function db(): Client {
  if (!client) {
    const url = process.env.TURSO_DATABASE_URL || "file:argus.db";
    client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  }
  return client;
}

async function ensure() {
  if (!ready) {
    ready = (async () => {
      for (const s of SCHEMA) await db().execute(s);
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}

export async function all<T = Record<string, unknown>>(sql: string, args: InValue[] = []): Promise<T[]> {
  await ensure();
  const r = await db().execute({ sql, args });
  return r.rows.map((row) => ({ ...row }) as T);
}

export async function one<T = Record<string, unknown>>(sql: string, args: InValue[] = []): Promise<T | null> {
  const rows = await all<T>(sql, args);
  return rows[0] ?? null;
}

export async function run(sql: string, args: InValue[] = []) {
  await ensure();
  return db().execute({ sql, args });
}

export async function batch(stmts: { sql: string; args: InValue[] }[]) {
  await ensure();
  if (!stmts.length) return;
  for (let i = 0; i < stmts.length; i += 200) {
    await db().batch(stmts.slice(i, i + 200), "write");
  }
}

export async function getSetting(key: string): Promise<string | null> {
  const r = await one<{ value: string }>(`SELECT value FROM settings WHERE key = ?`, [key]);
  return r?.value ?? null;
}

export async function setSetting(key: string, value: string) {
  await run(`INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, [key, value]);
}

export const nowIso = () => new Date().toISOString();
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
