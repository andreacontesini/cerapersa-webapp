/** Categorie delle voci di costo (Step 42). Dallo Step 43 conta solo "fragranza" (la voce Fragranza). */
export const MATERIAL_CATEGORIES = ["fragranza", "packaging", "accessori", "altro"] as const;
export type MaterialCategory = (typeof MATERIAL_CATEGORIES)[number];
