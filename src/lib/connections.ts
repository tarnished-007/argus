import { apifyEnabled } from "./apify";
import { claudeEnabled } from "./claude";
import { metaToken } from "./meta";

export async function connections() {
  return {
    meta: !!(await metaToken()),
    apify: apifyEnabled(),
    claude: claudeEnabled(),
    db: !!process.env.TURSO_DATABASE_URL,
  };
}
