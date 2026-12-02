import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * Lavoro da completare dopo la risposta, senza farla aspettare.
 * Su Cloudflare usa direttamente ctx.waitUntil: `after()` di Next, in alcune risposte,
 * ritardava la pagina fino alla fine del lavoro.
 */
export function runInBackground(label: string, task: () => Promise<unknown>) {
  const promise = task().catch(async (e) => {
    // Nel registro di sistema (import ritardato: niente database nei test che non lo usano)
    try {
      const [{ getDb }, { systemLog }] = await Promise.all([
        import("./db/server"),
        import("./system-log"),
      ]);
      await systemLog(getDb(), {
        level: "error",
        source: "server",
        message: `${label} non riuscito: ${(e as Error)?.message ?? e}`,
        detail: e,
      });
    } catch {
      console.error(`${label} non riuscito`, e);
    }
  });
  try {
    const { ctx } = getCloudflareContext();
    if (ctx?.waitUntil) {
      ctx.waitUntil(promise);
      return;
    }
  } catch {
    // fuori da Cloudflare (test, sviluppo senza binding): il lavoro prosegue da solo
  }
  void promise;
}
