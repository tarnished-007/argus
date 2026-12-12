import { apifyReady } from "./apify";
import { metaToken } from "./meta";

export async function connections() {
  return {
    meta: !!(await metaToken()),
    apify: await apifyReady(),
    db: !!process.env.TURSO_DATABASE_URL,
  };
}
