import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { D1Database } from "./d1";

/** Database D1 della cassa (binding "DB" in wrangler.jsonc). */
export function getDb(): D1Database {
  const env = getCloudflareContext().env as unknown as { DB?: D1Database };
  if (!env.DB) {
    throw new Error(
      "Database D1 non configurato: manca il binding DB (wrangler.jsonc e progetto Cloudflare).",
    );
  }
  return env.DB;
}
