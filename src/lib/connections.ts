import { apifyEnabled } from "./apify";
import { metaToken } from "./meta";

export async function connections() {
  return {
    meta: !!(await metaToken()),
    apify: apifyEnabled(),
    db: !!process.env.TURSO_DATABASE_URL,
  };
}
