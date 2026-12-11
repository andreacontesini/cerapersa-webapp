import { getCostData, type CostData } from "./costs-repo";
import type { D1Database } from "./db/d1";
import type { Fragrance } from "./fragrances";
import { listFragrances } from "./fragrances-repo";
import type { PlanRow } from "./production-plan";
import { getPlan } from "./production-plan-repo";

export interface ProductionPageData extends CostData {
  fragrances: Fragrance[];
  plan: PlanRow[];
}

/** Tutto quello che serve a Produzione e alla pagina stampabile (Step 43). */
export async function getProductionPageData(db: D1Database): Promise<ProductionPageData> {
  const [cost, fragrances, plan] = await Promise.all([
    getCostData(db),
    listFragrances(db),
    getPlan(db),
  ]);
  return { ...cost, fragrances, plan };
}
