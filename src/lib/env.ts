import "server-only";
import { z } from "zod";

/**
 * Variabili d'ambiente lette e validate **al primo utilizzo** (non alla build):
 * su Cloudflare i segreti esistono solo a runtime.
 * Ogni gruppo si valida separatamente, così una variabile mancante dello Step 9
 * non blocca le funzioni degli step precedenti.
 */

const idList = z
  .string()
  .trim()
  .regex(/^(\d+(\s*,\s*\d+)*)?$/, "deve essere una lista di id numerici separati da virgola")
  .transform((v) => (v ? v.split(",").map((id) => Number(id.trim())) : []));

const optionalId = z
  .string()
  .trim()
  .regex(/^\d*$/, "deve essere un id numerico")
  .transform((v) => (v ? Number(v) : null));

const wooSchema = z.object({
  WOO_BASE_URL: z
    .url({ protocol: /^https$/, error: "deve essere un URL https" })
    .transform((v) => v.replace(/\/+$/, "")),
  WOO_CONSUMER_KEY: z.string().startsWith("ck_", "deve iniziare con ck_"),
  WOO_CONSUMER_SECRET: z.string().startsWith("cs_", "deve iniziare con cs_"),
  WOO_TEST_PRODUCT_ID: optionalId.prefault(""),
  WOO_WRITE_ALLOWLIST: idList.prefault(""),
});

const authSchema = z.object({
  /**
   * Password comune del primo avvio: serve solo finché non esiste nessun utente (Step 15).
   * Creati gli account si può togliere.
   */
  APP_PASSWORD: z
    .string()
    .trim()
    .transform((v) => v || undefined)
    .pipe(z.string().min(12, "deve avere almeno 12 caratteri").optional())
    .optional(),
  SESSION_SECRET: z.string().min(32, "deve avere almeno 32 caratteri (openssl rand -base64 32)"),
});

const webhookSchema = z.object({
  WOO_WEBHOOK_SECRET: z.string().min(16, "deve avere almeno 16 caratteri"),
});

const brevoSchema = z.object({
  BREVO_API_KEY: z.string().trim().min(10, "chiave API non valida"),
  BREVO_LIST_ID: optionalId.prefault(""),
  /** Nomi degli attributi del contatto su Brevo (standard: FIRSTNAME e LASTNAME) */
  BREVO_ATTR_FIRSTNAME: z.string().trim().min(1).prefault("FIRSTNAME"),
  BREVO_ATTR_LASTNAME: z.string().trim().min(1).prefault("LASTNAME"),
  BREVO_ATTR_EVENT: z.string().trim().min(1).prefault("EVENTO"),
});

export type WooEnv = z.output<typeof wooSchema>;
export type AuthEnv = z.output<typeof authSchema>;
export type WebhookEnv = z.output<typeof webhookSchema>;
export type BrevoEnv = z.output<typeof brevoSchema>;

export class EnvError extends Error {
  override name = "EnvError";
}

/** Valida un gruppo di variabili; in caso di errore elenca tutte quelle mancanti o non valide. */
export function parseEnv<S extends z.ZodType>(
  schema: S,
  source: Record<string, string | undefined>,
  group: string,
): z.output<S> {
  const result = schema.safeParse(source);
  if (result.success) return result.data;
  const problems = result.error.issues
    .map((i) => `  - ${i.path.join(".")}: ${i.code === "invalid_type" ? "mancante" : i.message}`)
    .join("\n");
  throw new EnvError(
    `Variabili d'ambiente (${group}) non valide:\n${problems}\n` +
      `In locale: .env.local · Su Cloudflare: Settings → Variables and Secrets.`,
  );
}

export const getWooEnv = (): WooEnv => parseEnv(wooSchema, process.env, "WooCommerce");
export const getAuthEnv = (): AuthEnv => parseEnv(authSchema, process.env, "accesso");
export const getWebhookEnv = (): WebhookEnv => parseEnv(webhookSchema, process.env, "webhook");

/** Configurazione Brevo, o null se BREVO_API_KEY non è impostata (invio disattivato). */
export const getBrevoEnv = (): BrevoEnv | null =>
  process.env.BREVO_API_KEY?.trim() ? parseEnv(brevoSchema, process.env, "Brevo") : null;

export const schemas = { wooSchema, authSchema, webhookSchema, brevoSchema };
