import { all, batch, nowIso, run } from "./db";

type ShopVariant = { price: string; compare_at_price: string | null; available?: boolean };
type ShopProduct = {
  id: number;
  title: string;
  handle: string;
  product_type: string;
  vendor: string;
  tags: string[] | string;
  created_at: string;
  published_at: string;
  updated_at: string;
  variants: ShopVariant[];
  images: { src: string }[];
};

export function cleanDomain(input: string) {
  return input.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "").toLowerCase();
}

/** Shopify stores publish their catalogue at /products.json. */
export async function syncStore(domainInput: string, name?: string) {
  const domain = cleanDomain(domainInput);
  const products: ShopProduct[] = [];
  try {
    for (let page = 1; page <= 8; page++) {
      const res = await fetch(`https://${domain}/products.json?limit=250&page=${page}`, {
        headers: { "user-agent": "Mozilla/5.0 (compatible; AdRadar/1.0)" },
        cache: "no-store",
      });
      if (!res.ok) throw new Error(page === 1 ? `This store did not share its catalogue (HTTP ${res.status}). It may not be on Shopify.` : "stop");
      const json = (await res.json()) as { products: ShopProduct[] };
      products.push(...json.products);
      if (json.products.length < 250) break;
    }
  } catch (e) {
    if ((e as Error).message !== "stop" && !products.length) {
      await run(`INSERT INTO stores(domain, name, last_synced_at, error) VALUES(?,?,?,?) ON CONFLICT(domain) DO UPDATE SET error = excluded.error, last_synced_at = excluded.last_synced_at`, [domain, name || domain, nowIso(), (e as Error).message]);
      throw e;
    }
  }

  const now = nowIso();
  const prev = new Map(
    (await all<{ id: string; price_min: number; compare_at: number | null }>(`SELECT id, price_min, compare_at FROM store_products WHERE domain = ?`, [domain])).map((p) => [p.id, p]),
  );
  const stmts: { sql: string; args: (string | number | null)[] }[] = [];
  for (const p of products) {
    const prices = p.variants.map((v) => parseFloat(v.price)).filter((n) => !Number.isNaN(n));
    const compares = p.variants.map((v) => parseFloat(v.compare_at_price || "")).filter((n) => !Number.isNaN(n) && n > 0);
    const min = prices.length ? Math.min(...prices) : null;
    const max = prices.length ? Math.max(...prices) : null;
    const cmp = compares.length ? Math.max(...compares) : null;
    const key = `${domain}:${p.id}`;
    const tags = Array.isArray(p.tags) ? p.tags.join(", ") : p.tags || "";
    stmts.push({
      sql: `INSERT INTO store_products (id, domain, product_id, title, handle, product_type, vendor, tags, price_min, price_max, compare_at, variants, available, image, created_at, published_at, updated_at, first_seen, last_seen)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET title=excluded.title, product_type=excluded.product_type, tags=excluded.tags, price_min=excluded.price_min, price_max=excluded.price_max,
              compare_at=excluded.compare_at, variants=excluded.variants, available=excluded.available, image=excluded.image, updated_at=excluded.updated_at, last_seen=excluded.last_seen`,
      args: [key, domain, String(p.id), p.title, p.handle, p.product_type || "", p.vendor || "", tags, min, max, cmp, p.variants.length,
        p.variants.some((v) => v.available !== false) ? 1 : 0, p.images?.[0]?.src || null, p.created_at, p.published_at, p.updated_at, now, now],
    });
    const old = prev.get(key);
    if (!old || old.price_min !== min || (old.compare_at ?? null) !== cmp) {
      stmts.push({ sql: `INSERT INTO price_history (product_key, price, compare_at, seen_at) VALUES (?,?,?,?)`, args: [key, min, cmp, now] });
    }
  }
  await batch(stmts);
  await run(
    `INSERT INTO stores(domain, name, last_synced_at, error) VALUES(?,?,?,NULL) ON CONFLICT(domain) DO UPDATE SET last_synced_at = excluded.last_synced_at, error = NULL, name = COALESCE(?, stores.name)`,
    [domain, name || domain, now, name || null],
  );
  return { domain, count: products.length };
}
