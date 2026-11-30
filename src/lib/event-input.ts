import { z } from "zod";
import type { CpEvent } from "./catalog";

/** Data reale in formato ISO (rifiuta es. 2026-02-30). */
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data non valida")
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
  }, "Data non valida");

export const eventInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Scrivi il nome del mercatino")
    .max(80, "Il nome può avere al massimo 80 caratteri"),
  date: isoDate,
  location: z
    .string()
    .trim()
    .max(80, "Il luogo può avere al massimo 80 caratteri")
    .optional()
    .transform((v) => v || null),
});

export type EventInput = z.infer<typeof eventInputSchema>;

export type ParseResult =
  | { ok: true; value: EventInput }
  | { ok: false; errors: Partial<Record<keyof EventInput, string>> };

export function parseEventInput(data: {
  name: unknown;
  date: unknown;
  location?: unknown;
}): ParseResult {
  const r = eventInputSchema.safeParse({ ...data, location: data.location ?? undefined });
  if (r.success) return { ok: true, value: r.data };
  const errors: Partial<Record<keyof EventInput, string>> = {};
  for (const issue of r.error.issues) {
    const key = issue.path[0] as keyof EventInput;
    errors[key] ??= issue.message;
  }
  return { ok: false, errors };
}

export const makeEvent = (input: EventInput, id: string = crypto.randomUUID()): CpEvent => ({
  id,
  name: input.name,
  date: input.date,
});
