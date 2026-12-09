import type { CostUnit } from "./costs";

/** Categorie delle materie prime (Step 42). Stesso elenco del CHECK in migrations/0025. */
export const MATERIAL_CATEGORIES = ["fragranza", "packaging", "accessori", "altro"] as const;
export type MaterialCategory = (typeof MATERIAL_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<MaterialCategory, string> = {
  fragranza: "Fragranze",
  packaging: "Packaging",
  accessori: "Accessori",
  altro: "Altro",
};

/** Unità proposta per una voce nuova della categoria (e mostrata se la categoria è vuota). */
export const CATEGORY_DEFAULT_UNIT: Record<MaterialCategory, CostUnit> = {
  fragranza: "g",
  packaging: "pz",
  accessori: "pz",
  altro: "pz",
};

/** Categorie usabili come riga generica di una formula (per ora solo la fragranza). */
export const GENERIC_CATEGORIES = ["fragranza"] as const satisfies readonly MaterialCategory[];

export const isMaterialCategory = (v: unknown): v is MaterialCategory =>
  typeof v === "string" && (MATERIAL_CATEGORIES as readonly string[]).includes(v);
