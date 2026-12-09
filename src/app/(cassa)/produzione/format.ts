import { formatQty, UNIT_LABELS, type CostUnit } from "@/lib/costs";
import type { ShoppingRow } from "@/lib/materials";

/** "1.250 g", "−9 g", "3 pz" */
export const formatAmount = (n: number, unit: CostUnit) =>
  `${formatQty(n).replace("-", "−")} ${UNIT_LABELS[unit]}`;

/** "2 × 100 g" */
export const formatPacks = (r: ShoppingRow) =>
  `${r.packs} × ${formatAmount(r.item.pack_qty, r.item.unit)}`;
